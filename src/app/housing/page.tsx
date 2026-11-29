import { AppShell } from "@/components/nav";
import { HousingCalendar, type HousingDay, type BookedOption } from "@/components/housing-calendar";
import { csrfValue, db, requireUser } from "@/lib/server";
import { addIsoDays, housingEditable, jerusalemDate, monthGridDates } from "@/lib/dates";
import { bookableVillages } from "@/lib/housing";

export const dynamic = "force-dynamic";

type HousingRow = { date: string; status: "IN_VILLAGE" | "MAYBE" | "AWAY"; option_id: number | null; option_name: string | null; village_name: string | null; cost_per_day: number | null; price_override: number | null };

export default async function Housing({ searchParams }: { searchParams: Promise<{ y?: string; m?: string }> }) {
  const user = await requireUser();
  if (user.role !== "PICKER") return null;
  const csrf = await csrfValue();
  const query = await searchParams;

  const today = jerusalemDate();
  const todayYear = Number(today.slice(0, 4));
  const todayMonth = Number(today.slice(5, 7));
  const requestedMonth = Number(query.m);
  const year = Number.isInteger(Number(query.y)) && Number(query.y) >= 2000 && Number(query.y) <= 2100 ? Number(query.y) : todayYear;
  const month = Number.isInteger(requestedMonth) && requestedMonth >= 1 && requestedMonth <= 12 ? requestedMonth : todayMonth;
  const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
  // Whole weeks: the neighbouring months' days that share a week with this month are editable here too.
  const gridDates = monthGridDates(monthStart.slice(0, 7));
  const label = new Intl.DateTimeFormat("he-IL", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${monthStart}T12:00:00Z`));

  const database = db();
  const rows = database.prepare(`SELECT h.date,h.status,o.id option_id,o.name option_name,v.name village_name,o.cost_per_day,h.price_override
    FROM housing_status h LEFT JOIN village_sleeping_options o ON o.id=h.sleeping_option_id LEFT JOIN villages v ON v.id=o.village_id
    WHERE h.user_id=? AND h.date>=? AND h.date<?`).all(user.id, gridDates[0]!, addIsoDays(gridDates.at(-1)!, 1)) as HousingRow[];
  const map = new Map(rows.map(r => [r.date, r]));

  const villages = bookableVillages(database, month);

  const days: HousingDay[] = gridDates.map(date => {
    const day = Number(date.slice(8, 10));
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    const row = map.get(date);
    const option: BookedOption | null = row?.option_id != null ? { id: row.option_id, name: row.option_name!, villageName: row.village_name!, costPerDay: row.cost_per_day! } : null;
    return { date, day, weekday, isToday: date === today, outside: !date.startsWith(monthStart.slice(0, 7)), locked: !housingEditable(date), status: row?.status ?? null, option, priceOverride: row?.price_override ?? null };
  });

  return (
    <AppShell user={user}>
      <h1>מגורים</h1>
      <p className="muted">בחרו כפר ואפשרות לינה, ואז עדכנו את סידור השינה שלכם לכל יום. ניתן לעדכן את היום הנוכחי עד השעה 18:00.</p>
      <HousingCalendar key={`${year}-${month}`} csrf={csrf} year={year} month={month} label={label} days={days} villages={villages} />
    </AppShell>
  );
}
