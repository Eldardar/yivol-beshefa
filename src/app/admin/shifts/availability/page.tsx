import { AppShell } from "@/components/nav";
import {
  WorkerAvailabilityView,
  type AvailabilityMonth,
  type WorkerOption,
  type AvailabilityByWorker,
  type AvailabilityOverviewDay,
  type NamedWorker
} from "@/components/worker-availability-view";
import { csrfValue, db, requireAdmin } from "@/lib/server";
import { addIsoDays, adminWorkerAvailabilityWindow, jerusalemDate, monthGridDates, monthRange, shiftMonthKey } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function ShiftsAvailability({ searchParams }: { searchParams: Promise<{ y?: string; m?: string }> }) {
  const user = await requireAdmin();
  const csrf = await csrfValue();
  const database = db();
  const query = await searchParams;

  // Only regular active workers; seasonal workers and community members are left out of this page.
  const workers = database.prepare("SELECT id,name,phone,avatar_version FROM users WHERE role='PICKER' AND active=1 AND worker_category='REGULAR' ORDER BY name").all() as WorkerOption[];
  const today = jerusalemDate();

  // Monthly overview: how many active workers filled each status per day.
  const todayYear = Number(today.slice(0, 4));
  const todayMonth = Number(today.slice(5, 7));
  const requestedMonth = Number(query.m);
  const year = Number.isInteger(Number(query.y)) && Number(query.y) >= 2000 && Number(query.y) <= 2100 ? Number(query.y) : todayYear;
  const month = Number.isInteger(requestedMonth) && requestedMonth >= 1 && requestedMonth <= 12 ? requestedMonth : todayMonth;
  const overviewRange = monthRange(year, month);
  const overviewDates = monthGridDates(overviewRange.start.slice(0, 7));
  const overviewLabel = new Intl.DateTimeFormat("he-IL", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${overviewRange.start}T12:00:00Z`));

  const overviewRows = database
    .prepare(
      `SELECT a.date,a.user_id,a.status FROM availability a JOIN users u ON u.id=a.user_id
       WHERE u.role='PICKER' AND u.active=1 AND u.worker_category='REGULAR' AND a.date>=? AND a.date<?`
    )
    .all(overviewDates[0]!, addIsoDays(overviewDates.at(-1)!, 1)) as Array<{ date: string; user_id: number; status: "AVAILABLE" | "MAYBE" | "UNAVAILABLE" }>;
  const statusByDateUser = new Map<string, Map<number, "AVAILABLE" | "MAYBE" | "UNAVAILABLE">>();
  for (const row of overviewRows) {
    const byUser = statusByDateUser.get(row.date) ?? new Map();
    byUser.set(row.user_id, row.status);
    statusByDateUser.set(row.date, byUser);
  }

  const overviewDays: AvailabilityOverviewDay[] = overviewDates.map(date => {
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    const byUser = statusByDateUser.get(date);
    const workersByStatus = { available: [] as NamedWorker[], maybe: [] as NamedWorker[], unavailable: [] as NamedWorker[], noResponse: [] as NamedWorker[] };
    for (const w of workers) {
      const entry: NamedWorker = { id: w.id, name: w.name, avatar_version: w.avatar_version };
      const status = byUser?.get(w.id);
      if (status === "AVAILABLE") workersByStatus.available.push(entry);
      else if (status === "MAYBE") workersByStatus.maybe.push(entry);
      else if (status === "UNAVAILABLE") workersByStatus.unavailable.push(entry);
      else workersByStatus.noResponse.push(entry);
    }
    return { date, day: Number(date.slice(8, 10)), weekday, isToday: date === today, outside: !date.startsWith(overviewRange.start.slice(0, 7)), workersByStatus };
  }).filter(d => d.weekday !== 6);

  // Per-worker editing: 1 month back through 2 months ahead, admins fill in on a worker's behalf.
  const window = adminWorkerAvailabilityWindow();
  // Months' grids spill into the neighbouring weeks, so load those days too.
  const gridStart = monthGridDates(window.start.slice(0, 7))[0]!;
  const gridEnd = addIsoDays(monthGridDates(addIsoDays(window.end, -1).slice(0, 7)).at(-1)!, 1);
  const rows = database
    .prepare("SELECT user_id,date,status FROM availability WHERE date>=? AND date<?")
    .all(gridStart, gridEnd) as Array<{ user_id: number; date: string; status: "AVAILABLE" | "MAYBE" | "UNAVAILABLE" }>;

  const availabilityByWorker: AvailabilityByWorker = {};
  for (const row of rows) (availabilityByWorker[row.user_id] ??= {})[row.date] = row.status;

  const firstMonthKey = window.start.slice(0, 7);
  const lastDay = new Date(`${window.end}T12:00:00Z`);
  lastDay.setUTCDate(lastDay.getUTCDate() - 1);
  const lastMonthKey = lastDay.toISOString().slice(0, 7);

  const months: AvailabilityMonth[] = [];
  for (let monthKey = firstMonthKey; monthKey <= lastMonthKey; monthKey = shiftMonthKey(monthKey, 1)) {
    const monthLabel = new Intl.DateTimeFormat("he-IL", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${monthKey}-01T12:00:00Z`));
    const monthDays = monthGridDates(monthKey).map(date => {
      const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
      return { date, day: Number(date.slice(8, 10)), weekday, isToday: date === today, isPast: date < today, outside: !date.startsWith(monthKey) };
    });
    months.push({ key: monthKey, label: monthLabel, days: monthDays });
  }

  return (
    <AppShell user={user}>
      <h1>זמינות עובדים</h1>
      <WorkerAvailabilityView
        workers={workers}
        months={months}
        availabilityByWorker={availabilityByWorker}
        csrf={csrf}
        overview={{ year, month, label: overviewLabel, days: overviewDays }}
      />
    </AppShell>
  );
}
