import { AppShell } from "@/components/nav";
import { AvailabilityPicker, type AvailabilityMonth } from "@/components/availability-picker";
import { csrfValue, db, requireUser } from "@/lib/server";
import { availabilityWindow, monthGridDates, shiftMonthKey } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function Availability({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const user = await requireUser();
  if (user.role !== "PICKER") return null;
  const csrf = await csrfValue();
  const { saved, error } = await searchParams;
  const window = availabilityWindow();
  const firstMonthKey = window.start.slice(0, 7);
  const lastDay = new Date(`${window.end}T12:00:00Z`);
  lastDay.setUTCDate(lastDay.getUTCDate() - 1);
  const lastMonthKey = lastDay.toISOString().slice(0, 7);

  const existing = db().prepare("SELECT date,status FROM availability WHERE user_id=? AND date>=? AND date<?").all(user.id, window.start, window.end) as { date: string; status: string }[];
  const map = new Map(existing.map(x => [x.date, x.status]));

  const months: AvailabilityMonth[] = [];
  for (let monthKey = firstMonthKey; monthKey <= lastMonthKey; monthKey = shiftMonthKey(monthKey, 1)) {
    const monthStart = `${monthKey}-01`;
    // Whole weeks: the neighbouring months' days that share a week with this month are real, editable cells too.
    const days = monthGridDates(monthKey).map(date => {
      const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
      const locked = date < window.start || date >= window.end;
      const status = (map.get(date) as "AVAILABLE" | "MAYBE" | "UNAVAILABLE" | undefined) ?? null;
      return { date, day: Number(date.slice(8, 10)), weekday, status, locked, outside: !date.startsWith(monthKey) };
    });
    const label = new Intl.DateTimeFormat("he-IL", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${monthStart}T12:00:00Z`));
    months.push({ key: monthKey, label, days });
  }

  return (
    <AppShell user={user}>
      <h1>זמינות לעבודה</h1>
      <p className="muted">ניתן לעדכן זמינות ל-60 הימים הבאים החל ממחר. נא לסמן תשובה לכל יום, כולל ימים שבהם אין כוונה לעבוד.</p>
      {saved && <p className="alert">הזמינות נשמרה</p>}
      {error && <p className="alert" role="alert">{error}</p>}
      <AvailabilityPicker csrf={csrf} months={months} />
    </AppShell>
  );
}
