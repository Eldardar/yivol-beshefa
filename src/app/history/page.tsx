import { AppShell } from "@/components/nav";
import { db, requireUser } from "@/lib/server";
import { formatHebrewShortDate, jerusalemDate } from "@/lib/dates";
import { PERIOD_VIEWS, resolvePeriod, type PeriodQuery } from "@/lib/period";
import { UNIT_LABEL, type Unit } from "@/lib/units";
import { PeriodControl, PeriodTabs } from "@/components/period-nav";
import { formatMoney } from "@/lib/format";
import { paidHours } from "@/lib/hours";

export const dynamic = "force-dynamic";

const BASE = "/history";
const HISTORY_VIEWS = PERIOD_VIEWS.filter(v => v.key !== "custom");
// עמודות השכר (לשעה וסה״כ למשמרת) מוצגות למשמרות מתאריך זה ואילך
const EARNINGS_FROM = "2026-12-01";

type HistoryRow = { id: number; date: string; status: string; farm: string; crop: string; start_time: string | null; end_time: string | null };

// Gold when the worker met their goal for a unit, red when they fell short; uncolored until a quantity is entered.
function goalResultClass(goal: number, produced: number | undefined): string | undefined {
  if (goal <= 0 || produced == null) return undefined;
  return produced >= goal ? "goal-cell--met" : "goal-cell--missed";
}

export default async function History({ searchParams }: { searchParams: Promise<PeriodQuery & { saved?: string; error?: string }> }) {
  const user = await requireUser();
  if (user.role !== "PICKER") return null;
  const query = await searchParams;
  const { saved, error } = query;
  const today = jerusalemDate();
  const period = resolvePeriod(query, today, { views: HISTORY_VIEWS, defaultView: "month" });
  const { start: rangeStart = "", end: rangeEnd = "9999-12-31" } = period.range;

  const rows = db()
    .prepare(
      `SELECT s.id,s.date,s.status,f.name farm,pf.fruit_type crop,sh.start_time,sh.end_time FROM shift_pickers sp
       JOIN shifts s ON s.id=sp.shift_id JOIN plantation_fields pf ON pf.id=s.plantation_field_id JOIN farms f ON f.id=pf.farm_id
       LEFT JOIN shift_hours sh ON sh.shift_id=s.id AND sh.user_id=sp.user_id
       WHERE sp.user_id=? AND s.status IN ('PUBLISHED','COMPLETED') AND (s.date<? OR s.status='COMPLETED')
         AND s.date>=? AND s.date<?
       ORDER BY s.date DESC`
    )
    .all(user.id, today, rangeStart, rangeEnd) as HistoryRow[];

  const quantityRows = db().prepare("SELECT shift_id,quantity,unit FROM quantities WHERE user_id=?").all(user.id) as Array<{ shift_id: number; quantity: number; unit: Unit }>;
  const quantitiesByShift = new Map<number, Array<{ quantity: number; unit: Unit }>>();
  for (const q of quantityRows) {
    const arr = quantitiesByShift.get(q.shift_id) ?? [];
    arr.push({ quantity: q.quantity, unit: q.unit });
    quantitiesByShift.set(q.shift_id, arr);
  }
  const goalRows = db().prepare("SELECT shift_id,unit,goal FROM worker_goals WHERE user_id=?").all(user.id) as Array<{ shift_id: number; unit: Unit; goal: number }>;
  const goalsByShift = new Map<number, Array<{ unit: Unit; goal: number }>>();
  for (const g of goalRows) {
    const arr = goalsByShift.get(g.shift_id) ?? [];
    arr.push({ unit: g.unit, goal: g.goal });
    goalsByShift.set(g.shift_id, arr);
  }
  const quantityParts = (id: number) => {
    const lines = quantitiesByShift.get(id) ?? [];
    const goals = goalsByShift.get(id) ?? [];
    const goalUnits = new Set(goals.map(g => g.unit));
    const byUnit = new Map(lines.map(l => [l.unit, l.quantity]));
    const parts: Array<{ key: string; className?: string; node: React.ReactNode }> = goals.map(g => ({
      key: `g-${g.unit}`,
      className: goalResultClass(g.goal, byUnit.get(g.unit)),
      node: <><span dir="ltr" className="ltr-field">{byUnit.get(g.unit) ?? "—"}/{g.goal}</span> {UNIT_LABEL[g.unit]}</>
    }));
    for (const l of lines) if (!goalUnits.has(l.unit)) parts.push({ key: `q-${l.unit}`, node: <>{l.quantity} {UNIT_LABEL[l.unit]}</> });
    return parts;
  };
  const shiftEarningsRows = db()
    .prepare(
      `SELECT q.shift_id shift_id, SUM(unit_amount(q.quantity, r.rate_nis, r.tiers)) amount FROM quantities q
       JOIN shifts s ON s.id=q.shift_id
       JOIN field_unit_rates r ON r.field_id=s.plantation_field_id AND r.unit=q.unit
       WHERE q.user_id=? AND s.date>=? GROUP BY q.shift_id`
    )
    .all(user.id, EARNINGS_FROM) as Array<{ shift_id: number; amount: number }>;
  const earningsByShift = new Map(shiftEarningsRows.map(r => [r.shift_id, r.amount]));
  const showEarnings = rows.some(x => x.date >= EARNINGS_FROM);
  const shiftEarnings = (x: HistoryRow) => {
    if (x.date < EARNINGS_FROM) return null;
    const total = earningsByShift.get(x.id);
    if (total == null) return null;
    const hours = x.start_time && x.end_time ? paidHours(x.start_time, x.end_time) : 0;
    return { total, perHour: hours > 0 ? total / hours : null };
  };
  const periodTotal = rows.reduce((sum, x) => sum + (shiftEarnings(x)?.total ?? 0), 0);
  const totalLabel = period.view === "month" ? "סה״כ החודש" : period.view === "year" ? "סה״כ השנה" : "סה״כ";
  const hoursText = (x: HistoryRow) => (x.start_time && x.end_time ? `${x.start_time}–${x.end_time}` : "—");

  return (
    <AppShell user={user}>
      <h1>היסטוריה וכמויות</h1>
      <PeriodTabs period={period} basePath={BASE} views={HISTORY_VIEWS} label="תקופת ההיסטוריה" />
      <div className="table-toolbar">
        <PeriodControl period={period} basePath={BASE} />
      </div>
      {saved && <p className="alert" role="status">הדיווח נשמר</p>}
      {error && <p className="alert" role="alert">{error}</p>}

      <div className="table-wrap card">
        <table className="table">
          <thead><tr><th>תאריך</th><th>חקלאי</th><th>כמות</th>{showEarnings && <><th>לשעה</th><th>סה״כ משמרת</th></>}</tr></thead>
          <tbody>
            {rows.map(x => {
              const parts = quantityParts(x.id);
              const earnings = showEarnings ? shiftEarnings(x) : null;
              return (
                <tr key={x.id}>
                  <td>
                    <span className="cell-main">{formatHebrewShortDate(x.date)}</span>
                    <span className="cell-sub"><span dir="ltr" className="ltr-field">{hoursText(x)}</span></span>
                  </td>
                  <td>
                    <span className="cell-main">{x.farm}</span>
                    <span className="cell-sub">{x.crop}</span>
                  </td>
                  <td>{parts.length ? parts.map((p) => <span key={p.key} className={p.className ? `unit-line ${p.className}` : "unit-line"}>{p.node}</span>) : "—"}</td>
                  {showEarnings && <>
                    <td>{earnings?.perHour != null ? formatMoney(earnings.perHour) : "—"}</td>
                    <td>{earnings ? formatMoney(earnings.total) : "—"}</td>
                  </>}
                </tr>
              );
            })}
          </tbody>
          {showEarnings && (
            <tfoot>
              <tr><td colSpan={4}>{totalLabel}</td><td>{formatMoney(periodTotal)}</td></tr>
            </tfoot>
          )}
        </table>
        {rows.length === 0 && <p className="muted">{period.view === "all" ? "אין היסטוריה להצגה עדיין." : `אין היסטוריה להצגה ב${period.view === "year" ? "שנת " : ""}${period.label}.`}</p>}
      </div>
    </AppShell>
  );
}
