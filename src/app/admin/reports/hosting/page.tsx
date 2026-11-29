import Link from "next/link";
import { AppShell } from "@/components/nav";
import { CalendarMonthNav } from "@/components/calendar-month-nav";
import { HostingCalendar } from "@/components/hosting-calendar";
import { HEBREW_MONTHS, jerusalemDate, monthRange } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import { addDays, stayNights } from "@/lib/guest-bookings";
import { db, requireAdmin } from "@/lib/server";
import { GuestBookingService } from "@/lib/services/guest-bookings";

export const dynamic = "force-dynamic";

/** Village key for a booking; bookings whose village was deleted group by the name they kept. */
const keyOf = (b: { villageId: number | null; villageName: string }) => (b.villageId === null ? `name:${b.villageName}` : String(b.villageId));

/** Monthly calendar of guest bookings: for each night, how many active bookings each offered village has. */
export default async function HostingReport({ searchParams }: { searchParams: Promise<{ y?: string; m?: string }> }) {
  const user = await requireAdmin();
  const query = await searchParams;
  const today = jerusalemDate();
  const y = Number(query.y), m = Number(query.m);
  const year = Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : Number(today.slice(0, 4));
  const month = Number.isInteger(m) && m >= 1 && m <= 12 ? m : Number(today.slice(5, 7));
  const range = monthRange(year, month);
  const database = db();
  const service = new GuestBookingService(database);
  const bookings = service.activeInRange(range);
  // Guests leaving on the 1st slept here last month; the day view still lists them under "leaving in the morning".
  const leavingOnFirst = service.activeInRange({ start: addDays(range.start, -1), end: range.start }).filter(b => b.checkOut === range.start);

  // Offered villages: any with a published option, plus any that has bookings this month (even if unpublished since).
  const offered = database.prepare("SELECT DISTINCT v.id,v.name FROM villages v JOIN village_sleeping_options o ON o.village_id=v.id WHERE o.guest_published=1 AND v.active=1").all() as Array<{ id: number; name: string }>;
  const villages = new Map<string, string>(offered.map(v => [String(v.id), v.name]));
  for (const b of bookings) villages.set(keyOf(b), b.villageName);
  const villageKeys = [...villages.keys()].sort((a, b) => villages.get(a)!.localeCompare(villages.get(b)!, "he"));

  const counts = new Map<string, Map<string, number>>();
  const totals = new Map<string, { bookings: number; nights: number; guestNights: number; total: number }>();
  for (const b of bookings) {
    const key = keyOf(b);
    const t = totals.get(key) ?? { bookings: 0, nights: 0, guestNights: 0, total: 0 };
    t.bookings += 1;
    for (const night of stayNights(b.checkIn, b.checkOut)) {
      if (night < range.start || night >= range.end) continue;
      const day = counts.get(night) ?? new Map<string, number>();
      day.set(key, (day.get(key) ?? 0) + 1);
      counts.set(night, day);
      t.nights += 1;
      t.guestNights += b.guests;
    }
    t.total += b.total;
    totals.set(key, t);
  }

  const calendarBookings = [...bookings, ...leavingOnFirst].map(b => ({ ...b, villageKey: keyOf(b) }));
  const days: string[] = [];
  for (let d = range.start; d < range.end; d = addDays(d, 1)) days.push(d);
  const leading = new Date(`${range.start}T12:00:00Z`).getUTCDay();
  const label = `${HEBREW_MONTHS[month - 1]} ${year}`;

  return (
    <AppShell user={user}>
      <h1>דוח אירוח</h1>
      <p className="muted">מספר ההזמנות הפעילות (ממתינות לתשלום ומאושרות) בכל כפר, לכל לילה. לחיצה על יום מציגה את ההזמנות שלו. לכל ההזמנות: <Link href="/admin/bookings">הזמנות אירוח</Link>.</p>
      <section className="calendar-month">
        <CalendarMonthNav year={year} month={month} basePath="/admin/reports/hosting" />
        {villageKeys.length === 0 ? (
          <section className="card empty-state"><p>עדיין אין אפשרויות לינה שפורסמו לאורחים. אפשר לפרסם אותן בעמוד הכפרים.</p></section>
        ) : (
          <HostingCalendar label={label} days={days} leading={leading} today={today} villages={villageKeys.map(key => ({ key, name: villages.get(key)! }))} bookings={calendarBookings} />
        )}
      </section>
      {totals.size > 0 && (
        <section className="card table-wrap">
          <h2>סיכום {label}</h2>
          <table className="table">
            <thead><tr><th>כפר</th><th>הזמנות</th><th>לילות תפוסים</th><th>לילות אורח</th><th>סכום ההזמנות</th></tr></thead>
            <tbody>
              {villageKeys.filter(key => totals.has(key)).map(key => {
                const t = totals.get(key)!;
                return <tr key={key}><td>{villages.get(key)}</td><td>{t.bookings}</td><td>{t.nights}</td><td>{t.guestNights}</td><td>{formatMoney(t.total)}</td></tr>;
              })}
            </tbody>
          </table>
          <p className="muted">לילות אורח = לילות × מספר האורחים. סכום ההזמנות כולל את כל ההזמנות שיש להן לילה בחודש הזה, גם אם הן נמשכות לחודש אחר.</p>
        </section>
      )}
    </AppShell>
  );
}
