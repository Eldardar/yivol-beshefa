import { AppShell } from "@/components/nav";
import { CalendarView, type CalendarDay, type CalendarEvent, type CalendarHousing, type CalendarShift, type CalendarPicker } from "@/components/calendar-view";
import type { UnitRatesByField } from "@/components/shifts-table";
import { csrfValue, db, requireUser } from "@/lib/server";
import type { SessionUser } from "@/lib/services/auth";
import { AdminEventService } from "@/lib/services/admin-events";
import { addIsoDays, isoWeekday, jerusalemDate, weekPadding } from "@/lib/dates";
import { getHolidays } from "@/lib/holidays";
import type { Unit } from "@/lib/units";
import { buildUnitPricingByField } from "@/lib/pricing";
import { workerShiftsBetween, workerVillageNightsBetween } from "@/lib/worker-calendar";

export const dynamic = "force-dynamic";

type ShiftRow = {
  id: number;
  date: string;
  start_time: string;
  end_time: string;
  notes: string;
  leader: string | null;
  farm: string;
  address: string;
  navigation_link: string | null;
  fruit_type: string;
  fruit_subtype: string;
  plantation_field_id: number;
};

type MonthQuery = { y?: string; m?: string; saved?: string; error?: string };

function resolveMonth(query: MonthQuery) {
  const today = jerusalemDate();
  const todayYear = Number(today.slice(0, 4));
  const todayMonth = Number(today.slice(5, 7));
  const requestedMonth = Number(query.m);
  const year = Number.isInteger(Number(query.y)) && Number(query.y) >= 2000 && Number(query.y) <= 2100 ? Number(query.y) : todayYear;
  const month = Number.isInteger(requestedMonth) && requestedMonth >= 1 && requestedMonth <= 12 ? requestedMonth : todayMonth;
  const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const label = new Intl.DateTimeFormat("he-IL", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${monthStart}T12:00:00Z`));
  // Whole weeks, like Google Calendar: the grid starts on the Sunday on or before the 1st and ends on the last
  // Saturday, so it spills into the neighbouring months. `gridEnd` is exclusive.
  const padding = weekPadding(monthStart, addIsoDays(monthStart, daysInMonth - 1));
  const gridStart = padding.leading[0] ?? monthStart;
  const gridEnd = addIsoDays(padding.trailing.at(-1) ?? addIsoDays(monthStart, daysInMonth - 1), 1);
  const gridDates: string[] = [];
  for (let d = gridStart; d < gridEnd; d = addIsoDays(d, 1)) gridDates.push(d);
  return { today, year, month, monthStart, gridStart, gridEnd, gridDates, label };
}

/** Holidays for every month the grid touches, keyed by ISO date. */
function holidaysByDateIn(gridDates: string[]) {
  const holidaysByDate = new Map<string, CalendarDay["holidays"]>();
  const months = [...new Set(gridDates.map(d => d.slice(0, 7)))];
  for (const key of months) {
    for (const h of getHolidays(Number(key.slice(0, 4)), Number(key.slice(5, 7)))) {
      const list = holidaysByDate.get(h.date);
      if (list) list.push({ name: h.name, religion: h.religion }); else holidaysByDate.set(h.date, [{ name: h.name, religion: h.religion }]);
    }
  }
  return holidaysByDate;
}

function dayMeta(date: string, monthStart: string, today: string) {
  return { date, day: Number(date.slice(8, 10)), weekday: isoWeekday(date), isToday: date === today, outside: date.slice(0, 7) !== monthStart.slice(0, 7) };
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<MonthQuery> }) {
  const user = await requireUser();
  const csrf = await csrfValue();
  const query = await searchParams;
  return user.role === "ADMIN" ? <AdminCalendar user={user} csrf={csrf} query={query} /> : <WorkerCalendar user={user} csrf={csrf} query={query} />;
}

/** A worker's own published shifts, nights in a village, holidays and the events published to everyone. */
function WorkerCalendar({ user, csrf, query }: { user: SessionUser; csrf: string; query: MonthQuery }) {
  const { today, year, month, monthStart, gridStart, gridEnd, gridDates, label } = resolveMonth(query);
  const database = db();
  const shifts = workerShiftsBetween(database, user.id, gridStart, gridEnd);

  const shiftIds = shifts.map(s => s.id);
  const pickersByShift = new Map<number, CalendarPicker[]>();
  const vehiclesByShift = new Map<number, { number: string; name: string }[]>();
  if (shiftIds.length > 0) {
    const placeholders = shiftIds.map(() => "?").join(",");
    const pickerRows = database
      .prepare(`SELECT sp.shift_id,u.name FROM shift_pickers sp JOIN users u ON u.id=sp.user_id WHERE sp.shift_id IN (${placeholders}) ORDER BY u.name`)
      .all(...shiftIds) as { shift_id: number; name: string }[];
    for (const p of pickerRows) {
      // Workers see who they work with, not other workers' hours or output.
      const picker: CalendarPicker = { name: p.name, startTime: null, endTime: null, quantities: [] };
      const list = pickersByShift.get(p.shift_id);
      if (list) list.push(picker); else pickersByShift.set(p.shift_id, [picker]);
    }
    const vehicleRows = database
      .prepare(`SELECT sv.shift_id,v.number,v.name FROM shift_vehicles sv JOIN vehicles v ON v.id=sv.vehicle_id WHERE sv.shift_id IN (${placeholders}) ORDER BY v.number`)
      .all(...shiftIds) as { shift_id: number; number: string; name: string }[];
    for (const v of vehicleRows) {
      const list = vehiclesByShift.get(v.shift_id);
      if (list) list.push({ number: v.number, name: v.name }); else vehiclesByShift.set(v.shift_id, [{ number: v.number, name: v.name }]);
    }
  }

  const shiftsByDate = new Map<string, CalendarShift[]>();
  for (const s of shifts) {
    const shift: CalendarShift = {
      id: s.id,
      startTime: s.start_time,
      endTime: s.end_time,
      farm: s.farm,
      address: s.address,
      navigationLink: s.navigation_link,
      fruitType: s.fruit_type,
      fruitSubtype: s.fruit_subtype,
      leader: s.leader,
      notes: s.notes,
      plantationFieldId: s.plantation_field_id,
      pickers: pickersByShift.get(s.id) ?? [],
      vehicles: vehiclesByShift.get(s.id) ?? []
    };
    const list = shiftsByDate.get(s.date);
    if (list) list.push(shift); else shiftsByDate.set(s.date, [shift]);
  }

  const housingByDate = new Map<string, CalendarHousing>(
    workerVillageNightsBetween(database, user.id, gridStart, gridEnd).map(h => [h.date, { status: h.status, village: h.village, option: h.option }])
  );
  const holidaysByDate = holidaysByDateIn(gridDates);
  const events = new AdminEventService(database).visibleBetween(user.id, gridStart, gridEnd).map((e): CalendarEvent => ({
    id: e.id, name: e.name, startDate: e.start_date, endDate: e.end_date, isPublished: e.is_published === 1, details: e.details, creator: e.creator, isMine: false
  }));

  const days: CalendarDay[] = gridDates.map(date => {
    const meta = dayMeta(date, monthStart, today);
    return { ...meta, shifts: shiftsByDate.get(meta.date) ?? [], birthdays: [], holidays: holidaysByDate.get(meta.date) ?? [], events: events.filter(e => e.startDate <= meta.date && e.endDate >= meta.date), housing: housingByDate.get(meta.date) ?? null };
  });

  return (
    <AppShell user={user}>
      <h1>לוח חודשי</h1>
      <p className="muted">המשמרות שלך, הלינות בכפר, החגים והאירועים לחודש {label}. יש ללחוץ על משמרת או אירוע לצפייה בפרטים.</p>
      <CalendarView year={year} month={month} label={label} days={days} unitRatesByField={{}} csrf={csrf} variant="worker" />
    </AppShell>
  );
}

function AdminCalendar({ user, csrf, query }: { user: SessionUser; csrf: string; query: MonthQuery }) {
  const { today, year, month, monthStart, gridStart, gridEnd, gridDates, label } = resolveMonth(query);
  const database = db();
  const shifts = database
    .prepare(
      `SELECT s.id,s.date,s.start_time,s.end_time,s.notes,u.name leader,f.name farm,f.address,f.navigation_link,pf.fruit_type,pf.fruit_subtype,s.plantation_field_id
       FROM shifts s LEFT JOIN users u ON u.id=s.leader_id JOIN plantation_fields pf ON pf.id=s.plantation_field_id JOIN farms f ON f.id=pf.farm_id
       WHERE s.status IN ('PUBLISHED','COMPLETED') AND s.date>=? AND s.date<?
       ORDER BY s.date,s.start_time`
    )
    .all(gridStart, gridEnd) as ShiftRow[];

  const shiftIds = shifts.map(s => s.id);
  const pickersByShift = new Map<number, CalendarPicker[]>();
  const vehiclesByShift = new Map<number, { number: string; name: string }[]>();
  if (shiftIds.length > 0) {
    const placeholders = shiftIds.map(() => "?").join(",");
    const pickerRows = database
      .prepare(
        `SELECT sp.shift_id,u.id user_id,u.name,sh.start_time,sh.end_time
         FROM shift_pickers sp JOIN users u ON u.id=sp.user_id
         LEFT JOIN shift_hours sh ON sh.shift_id=sp.shift_id AND sh.user_id=sp.user_id
         WHERE sp.shift_id IN (${placeholders}) ORDER BY u.name`
      )
      .all(...shiftIds) as { shift_id: number; user_id: number; name: string; start_time: string | null; end_time: string | null }[];
    const quantityRows = database
      .prepare(`SELECT shift_id,user_id,unit,quantity FROM quantities WHERE shift_id IN (${placeholders})`)
      .all(...shiftIds) as { shift_id: number; user_id: number; unit: Unit; quantity: number }[];
    const quantitiesByShiftUser = new Map<string, Array<{ unit: Unit; quantity: number }>>();
    for (const q of quantityRows) {
      const key = `${q.shift_id}_${q.user_id}`;
      (quantitiesByShiftUser.get(key) ?? quantitiesByShiftUser.set(key, []).get(key)!).push({ unit: q.unit, quantity: q.quantity });
    }
    for (const p of pickerRows) {
      const picker: CalendarPicker = { name: p.name, startTime: p.start_time, endTime: p.end_time, quantities: quantitiesByShiftUser.get(`${p.shift_id}_${p.user_id}`) ?? [] };
      const list = pickersByShift.get(p.shift_id);
      if (list) list.push(picker); else pickersByShift.set(p.shift_id, [picker]);
    }
    const vehicleRows = database
      .prepare(`SELECT sv.shift_id,v.number,v.name FROM shift_vehicles sv JOIN vehicles v ON v.id=sv.vehicle_id WHERE sv.shift_id IN (${placeholders}) ORDER BY v.number`)
      .all(...shiftIds) as { shift_id: number; number: string; name: string }[];
    for (const v of vehicleRows) {
      const list = vehiclesByShift.get(v.shift_id);
      if (list) list.push({ number: v.number, name: v.name }); else vehiclesByShift.set(v.shift_id, [{ number: v.number, name: v.name }]);
    }
  }

  const rateRows = database.prepare("SELECT field_id,unit,rate_nis,tiers FROM field_unit_rates").all() as Array<{ field_id: number; unit: Unit; rate_nis: number; tiers: string | null }>;
  const unitRatesByField: UnitRatesByField = buildUnitPricingByField(rateRows);

  const gridMonths = [...new Set(gridDates.map(d => d.slice(5, 7)))];
  const birthdayRows = database
    .prepare(`SELECT name,substr(date_of_birth,6,5) month_day FROM users WHERE active=1 AND date_of_birth IS NOT NULL AND substr(date_of_birth,6,2) IN (${gridMonths.map(() => "?").join(",")})`)
    .all(...gridMonths) as { name: string; month_day: string }[];
  const birthdaysByMonthDay = new Map<string, string[]>();
  for (const b of birthdayRows) {
    const list = birthdaysByMonthDay.get(b.month_day);
    if (list) list.push(b.name); else birthdaysByMonthDay.set(b.month_day, [b.name]);
  }

  const holidaysByDate = holidaysByDateIn(gridDates);

  const shiftsByDate = new Map<string, CalendarShift[]>();
  for (const s of shifts) {
    const shift: CalendarShift = {
      id: s.id,
      startTime: s.start_time,
      endTime: s.end_time,
      farm: s.farm,
      address: s.address,
      navigationLink: s.navigation_link,
      fruitType: s.fruit_type,
      fruitSubtype: s.fruit_subtype,
      leader: s.leader,
      notes: s.notes,
      plantationFieldId: s.plantation_field_id,
      pickers: pickersByShift.get(s.id) ?? [],
      vehicles: vehiclesByShift.get(s.id) ?? []
    };
    const list = shiftsByDate.get(s.date);
    if (list) list.push(shift); else shiftsByDate.set(s.date, [shift]);
  }

  const events = new AdminEventService(database).visibleBetween(user.id, gridStart, gridEnd).map((e): CalendarEvent => ({
    id: e.id, name: e.name, startDate: e.start_date, endDate: e.end_date, isPublished: e.is_published === 1, details: e.details, creator: e.creator, isMine: e.created_by === user.id
  }));

  const days: CalendarDay[] = gridDates.map(date => {
    const meta = dayMeta(date, monthStart, today);
    return { ...meta, shifts: shiftsByDate.get(meta.date) ?? [], birthdays: birthdaysByMonthDay.get(meta.date.slice(5)) ?? [], holidays: holidaysByDate.get(meta.date) ?? [], events: events.filter(e => e.startDate <= meta.date && e.endDate >= meta.date) };
  });

  return (
    <AppShell user={user}>
      <h1>לוח חודשי</h1>
      <p className="muted">כל המשמרות שפורסמו לחודש {label}. יש ללחוץ על משמרת לצפייה בפרטים, או על יום ריק בתא ליצירת אירוע.</p>
      {query.saved && <p className="alert" role="status">הפעולה הושלמה</p>}
      {query.error && <p className="alert" role="alert">{query.error}</p>}
      <CalendarView year={year} month={month} label={label} days={days} unitRatesByField={unitRatesByField} csrf={csrf} />
    </AppShell>
  );
}
