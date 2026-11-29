import type Database from "better-sqlite3";
import { ACTIVE_BOOKING_STATUSES, bookingTotal, isPaidNight, nightCount, paidNights, stayNights, stayProblem, type BookingRequest, type BookingStatus } from "@/lib/guest-bookings";

/** A booking rule the guest broke (dates taken, month closed, too many guests). The message is guest-facing. */
export class BookingUnavailableError extends Error {}

/** A sleeping option published to guests, with what the booking page needs. */
export type GuestOption = {
  id: number; villageId: number; villageName: string; villageDescription: string;
  name: string; description: string; pricePerPerson: number; units: number; maxPeople: number; secondNightFree: boolean; openMonths: number[];
};

export type GuestBooking = {
  id: number; sleepingOptionId: number | null; villageId: number | null; villageName: string; optionName: string;
  checkIn: string; checkOut: string; nights: number; paidNights: number; guests: number; pricePerPerson: number; secondNightFree: boolean; total: number;
  name: string; email: string; phone: string; notes: string; status: BookingStatus; createdAt: string; updatedAt: string;
};

export type AlertSettings = { push: boolean; email: boolean };
export type AdminRecipient = { id: number; name: string; email: string; push: boolean; emailAlerts: boolean };

/** Bookings one sender (address + email) may make per hour, and per address alone (shared Cloudflare edges). */
export const BOOKINGS_PER_HOUR = 5;
export const BOOKINGS_PER_ADDRESS_PER_HOUR = 30;

const ACTIVE_SQL = `status IN (${ACTIVE_BOOKING_STATUSES.map(s => `'${s}'`).join(",")})`;
const BOOKING_COLUMNS = `id,sleeping_option_id sleepingOptionId,village_id villageId,village_name villageName,option_name optionName,check_in checkIn,check_out checkOut,
  nights,paid_nights paidNights,guests,price_per_person pricePerPerson,second_night_free secondNightFree,total,name,email,phone,notes,status,created_at createdAt,updated_at updatedAt`;
const OPTION_SQL = `SELECT o.id,v.id villageId,v.name villageName,v.description villageDescription,o.name,o.guest_description description,
  o.guest_price_per_person pricePerPerson,o.guest_units units,o.guest_max_people maxPeople,o.guest_second_night_free secondNightFree
  FROM village_sleeping_options o JOIN villages v ON v.id=o.village_id
  WHERE o.guest_published=1 AND v.active=1 AND o.guest_price_per_person IS NOT NULL AND o.guest_units IS NOT NULL AND o.guest_max_people IS NOT NULL`;

type RawBooking = Omit<GuestBooking, "secondNightFree"> & { secondNightFree: number };
const toBooking = (row: RawBooking): GuestBooking => ({ ...row, secondNightFree: row.secondNightFree === 1 });

export class GuestBookingService {
  constructor(private readonly db: Database.Database) {}

  private withMonths(rows: Array<Omit<GuestOption, "openMonths" | "secondNightFree"> & { secondNightFree: number }>): GuestOption[] {
    const months = this.db.prepare("SELECT month FROM village_available_months WHERE village_id=? ORDER BY month");
    return rows.map(row => ({ ...row, secondNightFree: row.secondNightFree === 1, openMonths: (months.all(row.villageId) as Array<{ month: number }>).map(m => m.month) }));
  }

  /** Options guests can book: published, priced, in an active village. */
  publishedOptions(): GuestOption[] {
    return this.withMonths(this.db.prepare(`${OPTION_SQL} ORDER BY v.name,o.id`).all() as never);
  }

  publishedOption(id: number): GuestOption | undefined {
    return this.withMonths(this.db.prepare(`${OPTION_SQL} AND o.id=?`).all(id) as never)[0];
  }

  /** Nights in [from, to) on which every unit of the option is taken by an active booking. */
  fullNights(optionId: number, units: number, from: string, to: string): string[] {
    const rows = this.db.prepare(`SELECT check_in checkIn,check_out checkOut FROM guest_bookings WHERE sleeping_option_id=? AND ${ACTIVE_SQL} AND check_in<? AND check_out>?`)
      .all(optionId, to, from) as Array<{ checkIn: string; checkOut: string }>;
    const taken = new Map<string, number>();
    for (const row of rows) for (const night of stayNights(row.checkIn, row.checkOut)) if (night >= from && night < to) taken.set(night, (taken.get(night) ?? 0) + 1);
    return [...taken].filter(([, count]) => count >= units).map(([night]) => night).sort();
  }

  /**
   * Books a stay for a guest. Checks the window, open months, guest count and free units inside one write
   * transaction, so two guests can't take the last unit together. Returns null when the sender is over the
   * hourly limit; throws an Error with a guest-facing message when the stay can't be booked.
   */
  create(request: BookingRequest, today: string, clientHash: string | null): { booking: GuestBooking; recipients: AdminRecipient[] } | null {
    if (clientHash) {
      const recent = (sql: string, ...args: string[]) => (this.db.prepare(`SELECT COUNT(*) n FROM guest_bookings WHERE ${sql} AND created_at > datetime('now','-1 hour')`).get(...args) as { n: number }).n;
      if (recent("client_hash=? AND lower(email)=lower(?)", clientHash, request.email) >= BOOKINGS_PER_HOUR) return null;
      if (recent("client_hash=?", clientHash) >= BOOKINGS_PER_ADDRESS_PER_HOUR) return null;
    }
    return this.db.transaction(() => {
      const option = this.publishedOption(request.optionId);
      if (!option) throw new BookingUnavailableError("אפשרות הלינה אינה זמינה להזמנה");
      if (request.guests > option.maxPeople) throw new BookingUnavailableError(`אפשר עד ${option.maxPeople} אורחים ביחידה`);
      const fullNights = new Set(this.fullNights(option.id, option.units, request.checkIn, request.checkOut));
      const problem = stayProblem(request.checkIn, request.checkOut, { today, openMonths: new Set(option.openMonths), fullNights });
      if (problem) throw new BookingUnavailableError(problem);
      const nights = nightCount(request.checkIn, request.checkOut);
      const total = bookingTotal({ pricePerPerson: option.pricePerPerson, guests: request.guests, nights, secondNightFree: option.secondNightFree });
      const id = Number(this.db.prepare(`INSERT INTO guest_bookings(sleeping_option_id,village_id,village_name,option_name,check_in,check_out,nights,paid_nights,guests,price_per_person,second_night_free,total,name,email,phone,notes,client_hash)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(option.id, option.villageId, option.villageName, option.name, request.checkIn, request.checkOut, nights, paidNights(nights, option.secondNightFree),
        request.guests, option.pricePerPerson, option.secondNightFree ? 1 : 0, total, request.name, request.email, request.phone, request.notes, clientHash).lastInsertRowid);
      const booking = this.get(id)!;
      const recipients = this.adminRecipients();
      const notify = this.db.prepare("INSERT INTO notifications(user_id,title,body) VALUES(?,?,?)");
      for (const admin of recipients) notify.run(admin.id, "הזמנת אירוח חדשה", bookingSummary(booking));
      return { booking, recipients };
    }).immediate();
  }

  get(id: number): GuestBooking | undefined {
    const row = this.db.prepare(`SELECT ${BOOKING_COLUMNS} FROM guest_bookings WHERE id=?`).get(id) as RawBooking | undefined;
    return row && toBooking(row);
  }

  list(): GuestBooking[] {
    return (this.db.prepare(`SELECT ${BOOKING_COLUMNS} FROM guest_bookings ORDER BY check_in DESC,id DESC`).all() as RawBooking[]).map(toBooking);
  }

  pendingCount(): number {
    return (this.db.prepare("SELECT COUNT(*) n FROM guest_bookings WHERE status='PENDING'").get() as { n: number }).n;
  }

  /** Confirms or cancels a booking. Cancelled is final: it frees the dates for other guests. */
  setStatus(actorId: number, id: number, status: Exclude<BookingStatus, "PENDING">): GuestBooking {
    const actor = this.db.prepare("SELECT role,active FROM users WHERE id=?").get(actorId) as { role: string; active: number } | undefined;
    if (!actor?.active || actor.role !== "ADMIN") throw new Error("אין הרשאה");
    return this.db.transaction(() => {
      const booking = this.get(id);
      if (!booking) throw new Error("ההזמנה לא נמצאה");
      if (booking.status === "CANCELLED") throw new Error("ההזמנה כבר בוטלה");
      if (booking.status === status) throw new Error("ההזמנה כבר אושרה");
      this.db.prepare("UPDATE guest_bookings SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(status, id);
      this.db.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES(?,?,?,?,?)").run(actorId, status === "CONFIRMED" ? "CONFIRM" : "CANCEL", "GUEST_BOOKING", id, JSON.stringify({ from: booking.status }));
      return this.get(id)!;
    }).immediate();
  }

  alertSettings(userId: number): AlertSettings {
    const row = this.db.prepare("SELECT push,email FROM admin_booking_alerts WHERE user_id=?").get(userId) as { push: number; email: number } | undefined;
    return { push: row ? row.push === 1 : true, email: row ? row.email === 1 : true };
  }

  saveAlertSettings(userId: number, settings: AlertSettings): void {
    const user = this.db.prepare("SELECT role FROM users WHERE id=?").get(userId) as { role: string } | undefined;
    if (user?.role !== "ADMIN") throw new Error("אין הרשאה");
    this.db.prepare("INSERT INTO admin_booking_alerts(user_id,push,email) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET push=excluded.push,email=excluded.email")
      .run(userId, settings.push ? 1 : 0, settings.email ? 1 : 0);
  }

  /** Active admins and how each wants to hear about new bookings (defaults: push and email). */
  adminRecipients(): AdminRecipient[] {
    const rows = this.db.prepare(`SELECT u.id,u.name,u.email,COALESCE(a.push,1) wantsPush,COALESCE(a.email,1) wantsEmail FROM users u LEFT JOIN admin_booking_alerts a ON a.user_id=u.id
      WHERE u.role='ADMIN' AND u.active=1 ORDER BY u.id`).all() as Array<{ id: number; name: string; email: string; wantsPush: number; wantsEmail: number }>;
    return rows.map(row => ({ id: row.id, name: row.name, email: row.email, push: row.wantsPush === 1, emailAlerts: row.wantsEmail === 1 }));
  }

  /** Active bookings that have at least one night in [start, end). */
  activeInRange(range: { start: string; end: string }): GuestBooking[] {
    return (this.db.prepare(`SELECT ${BOOKING_COLUMNS} FROM guest_bookings WHERE ${ACTIVE_SQL} AND check_in<? AND check_out>? ORDER BY check_in,id`).all(range.end, range.start) as RawBooking[]).map(toBooking);
  }

  /** Every active guest night in the range, one entry per booking per night. Revenue is 0 on free nights. */
  guestNights(range: { start?: string; end?: string }): GuestNight[] {
    const start = range.start ?? "0000-01-01", end = range.end ?? "9999-12-31";
    const out: GuestNight[] = [];
    for (const b of this.activeInRange({ start, end })) {
      stayNights(b.checkIn, b.checkOut).forEach((date, index) => {
        if (date < start || date >= end) return;
        out.push({ bookingId: b.id, villageId: b.villageId, villageName: b.villageName, optionName: b.optionName, date, guest: b.name, guests: b.guests, status: b.status, revenue: isPaidNight(index, b.secondNightFree) ? b.pricePerPerson * b.guests : 0 });
      });
    }
    return out.sort((a, b) => a.date.localeCompare(b.date) || a.guest.localeCompare(b.guest));
  }
}

export type GuestNight = { bookingId: number; villageId: number | null; villageName: string; optionName: string; date: string; guest: string; guests: number; status: BookingStatus; revenue: number };

/** One line describing a booking, for notifications. */
export function bookingSummary(b: Pick<GuestBooking, "name" | "villageName" | "optionName" | "checkIn" | "checkOut" | "guests" | "nights">): string {
  const d = (iso: string) => `${Number(iso.slice(8, 10))}.${Number(iso.slice(5, 7))}`;
  return `${b.name} · ${b.villageName} – ${b.optionName} · ${d(b.checkIn)}–${d(b.checkOut)} (${b.nights} לילות) · ${b.guests} אורחים`;
}
