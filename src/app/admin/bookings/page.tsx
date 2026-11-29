import Link from "next/link";
import { AppShell } from "@/components/nav";
import { BookingActions } from "@/components/booking-actions";
import { formatHebrewDate, formatHebrewDateTime, jerusalemDate } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import { BOOKING_STATUS_LABELS } from "@/lib/guest-bookings";
import { csrfValue, db, requireAdmin } from "@/lib/server";
import { GuestBookingService, type GuestBooking } from "@/lib/services/guest-bookings";

export const dynamic = "force-dynamic";

/** Guest bookings from the public site: pending payment first, then upcoming, past and cancelled. */
export default async function AdminBookings({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const user = await requireAdmin();
  const csrf = await csrfValue();
  const { saved, error } = await searchParams;
  const today = jerusalemDate();
  const all = new GuestBookingService(db()).list();
  const byCheckIn = (a: GuestBooking, b: GuestBooking) => a.checkIn.localeCompare(b.checkIn) || a.id - b.id;
  const pending = all.filter(b => b.status === "PENDING").sort(byCheckIn);
  const upcoming = all.filter(b => b.status === "CONFIRMED" && b.checkOut > today).sort(byCheckIn);
  const past = all.filter(b => b.status === "CONFIRMED" && b.checkOut <= today);
  const cancelled = all.filter(b => b.status === "CANCELLED");

  const card = (b: GuestBooking) => (
    <article key={b.id} id={`booking-${b.id}`} className={`card stack booking-card booking-card--${b.status.toLowerCase()}`}>
      <div className="booking-card-head">
        <h3>{b.name}</h3>
        <span className={`tag booking-status booking-status--${b.status.toLowerCase()}`}>{BOOKING_STATUS_LABELS[b.status]}</span>
      </div>
      <p><strong>{b.villageName}</strong> · {b.optionName}</p>
      <dl className="booking-facts">
        <div><dt>הגעה</dt><dd>{formatHebrewDate(b.checkIn)}</dd></div>
        <div><dt>עזיבה</dt><dd>{formatHebrewDate(b.checkOut)}</dd></div>
        <div><dt>לילות</dt><dd>{b.nights}{b.nights > b.paidNights && <span className="muted"> ({b.nights - b.paidNights} חינם)</span>}</dd></div>
        <div><dt>אורחים</dt><dd>{b.guests}</dd></div>
        <div><dt>סה״כ</dt><dd>{formatMoney(b.total)} <span className="muted">({formatMoney(b.pricePerPerson)} לאדם ללילה)</span></dd></div>
      </dl>
      <p><a href={`mailto:${b.email}?subject=${encodeURIComponent(`ההזמנה שלך ביבול בשפע (${b.id})`)}`} dir="ltr">{b.email}</a> · <a href={`tel:${b.phone}`} dir="ltr">{b.phone}</a></p>
      {b.notes && <p style={{ whiteSpace: "pre-wrap" }}>{b.notes}</p>}
      <p className="muted">הזמנה {b.id} · התקבלה {formatHebrewDateTime(b.createdAt)}</p>
      <BookingActions csrf={csrf} bookingId={b.id} status={b.status} guestName={b.name} />
    </article>
  );
  const section = (title: string, items: GuestBooking[], empty?: string) => (items.length > 0 || empty) && (
    <section className="stack">
      <h2>{title} ({items.length})</h2>
      {items.length === 0 ? <p className="muted">{empty}</p> : <div className="booking-list">{items.map(card)}</div>}
    </section>
  );

  return (
    <AppShell user={user}>
      <h1>הזמנות אירוח</h1>
      <p className="muted">הזמנות של אורחים מהאתר. הזמנה חדשה ממתינה לתשלום ושומרת את התאריכים; אישור או ביטול שולחים לאורח/ת הודעה בדוא״ל. לתצוגה לפי ימים: <Link href="/admin/reports/hosting">דוח אירוח</Link>.</p>
      {saved && <p className="alert" role="status">הפעולה הושלמה</p>}
      {error && <p className="alert" role="alert">{error}</p>}
      {section("ממתינות לתשלום", pending, "אין הזמנות שממתינות לתשלום.")}
      {section("מאושרות וקרובות", upcoming, "אין הזמנות מאושרות קרובות.")}
      {section("הסתיימו", past)}
      {section("בוטלו", cancelled)}
    </AppShell>
  );
}
