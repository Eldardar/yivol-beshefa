import { incomeByFarm, incomeTotal, type IncomeShift } from "@/lib/accounting";
import { formatHebrewDate } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import { UNIT_LABEL } from "@/lib/units";

function quantityText(quantity: number) {
  return quantity.toLocaleString("he-IL", { maximumFractionDigits: 2 });
}

export function IncomeSummary({ shifts, label }: { shifts: IncomeShift[]; label: string }) {
  const farms = incomeByFarm(shifts);
  return (
    <div className="kpi-grid">
      <article className="kpi-card">
        <span className="kpi-label">סה&quot;כ הכנסות · {label}</span>
        <div className="metric">{formatMoney(incomeTotal(shifts))}</div>
      </article>
      <article className="kpi-card">
        <span className="kpi-label">משמרות שנסגרו</span>
        <div className="metric">{shifts.length}</div>
      </article>
      <article className="kpi-card">
        <span className="kpi-label">חקלאים</span>
        <div className="metric">{farms.length}</div>
      </article>
    </div>
  );
}

export function IncomeByFarmTable({ shifts }: { shifts: IncomeShift[] }) {
  const farms = incomeByFarm(shifts);
  if (farms.length === 0) return null;
  const total = incomeTotal(shifts);
  return (
    <section className="stack">
      <h2>לפי חקלאי</h2>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>חקלאי</th><th>משמרות</th><th>סה&quot;כ הכנסות</th><th>חלק מההכנסות</th></tr></thead>
          <tbody>
            {farms.map(f => (
              <tr key={f.farmId}>
                <td>{f.farmName}</td>
                <td>{f.shifts}</td>
                <td>{formatMoney(f.total)}</td>
                <td>{total > 0 ? `${Math.round((f.total / total) * 1000) / 10}%` : "—"}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr className="totals-row"><td>סה&quot;כ</td><td>{shifts.length}</td><td>{formatMoney(total)}</td><td>{total > 0 ? "100%" : "—"}</td></tr></tfoot>
        </table>
      </div>
    </section>
  );
}

export function IncomeTable({ shifts }: { shifts: IncomeShift[] }) {
  return (
    <section className="stack">
      <h2>לפי משמרת</h2>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>תאריך</th><th>חקלאי</th><th>חלקה וגידול</th><th>תוצאה סופית × הכנסה ליחידה</th><th>סה&quot;כ</th></tr></thead>
          <tbody>
            {shifts.length === 0 && <tr><td colSpan={5} className="muted">אין הכנסות ממשמרות שנסגרו בתקופה זו</td></tr>}
            {shifts.map(s => (
              <tr key={s.shiftId}>
                <td>{formatHebrewDate(s.date)}</td>
                <td>{s.farmName}</td>
                <td>{s.fieldLabel || "—"}</td>
                <td>
                  {s.lines.map(l => (
                    <div key={l.unit}>
                      {quantityText(l.quantity)} {UNIT_LABEL[l.unit]} ×{" "}
                      {l.rate != null ? formatMoney(l.rate) : <span className="muted" title="לא הוגדרה הכנסת החברה ליחידה זו בחלקה">ללא תעריף</span>}
                    </div>
                  ))}
                </td>
                <td>{formatMoney(s.total)}</td>
              </tr>
            ))}
          </tbody>
          {shifts.length > 0 && <tfoot><tr className="totals-row"><td colSpan={4}>סה&quot;כ הכנסות</td><td>{formatMoney(incomeTotal(shifts))}</td></tr></tfoot>}
        </table>
      </div>
      {shifts.some(s => s.missingRates > 0) && <p className="muted">ליחידות ללא &quot;הכנסת החברה ליחידה&quot; בחלקה אין הכנסה בחישוב — ניתן להגדיר אותה בעמוד ניהול חקלאים.</p>}
    </section>
  );
}
