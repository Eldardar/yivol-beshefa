import { formatAccounting, shareOfRevenue, statementNotes, type ProfitAndLoss, type StatementRow } from "@/lib/accounting";

function percent(amount: number | null, revenue: number | null): string {
  if (amount == null || revenue == null) return "";
  const share = shareOfRevenue(amount, revenue);
  if (share == null) return "-";
  const value = Math.round(share * 1000) / 10;
  return value < 0 ? `(${Math.abs(value)}%)` : `${value}%`;
}

export function ProfitLossStatement({ rows, current, prior, periodLabel, priorLabel }: { rows: StatementRow[]; current: ProfitAndLoss; prior: ProfitAndLoss | null; periodLabel: string; priorLabel: string | null }) {
  return (
    <article className="statement">
      <header className="statement-head">
        <div className="statement-company">יבול בשפע</div>
        <h2>דוח רווח והפסד</h2>
        <div className="statement-period">לתקופה: {periodLabel}</div>
        <div className="statement-unit">סכומים בש&quot;ח, ללא מע&quot;מ · בלתי מבוקר</div>
      </header>
      <div className="table-wrap">
        <table className="statement-table">
          <thead>
            <tr>
              <th scope="col" className="statement-label-col"></th>
              <th scope="col">באור</th>
              <th scope="col">{periodLabel}</th>
              <th scope="col">% מההכנסות</th>
              {prior && <th scope="col">{priorLabel}</th>}
              {prior && <th scope="col">% מההכנסות</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={`${row.kind}-${row.label}-${i}`} className={`statement-${row.kind}`}>
                <th scope="row">{row.label}</th>
                <td className="statement-note">{row.note ?? ""}</td>
                <td className="statement-num">{formatAccounting(row.current)}</td>
                <td className="statement-num statement-pct">{row.kind === "detail" ? "" : percent(row.current, current.revenue)}</td>
                {prior && <td className="statement-num">{formatAccounting(row.prior)}</td>}
                {prior && <td className="statement-num statement-pct">{row.kind === "detail" ? "" : percent(row.prior, prior.revenue)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="statement-notes">
        <h3>ביאורים</h3>
        <ol>{statementNotes(current).map(note => <li key={note}>{note}</li>)}</ol>
      </section>
    </article>
  );
}
