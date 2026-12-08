import { UNIT_LABEL, type Unit } from "@/lib/units";
import { formatHebrewShortDate } from "@/lib/dates";

export type GoalProgress = { unit: Unit; goal: number; done: number };

const formatQty = (value: number) => value.toLocaleString("he-IL", { maximumFractionDigits: 2 });

// Progress bars for one goal, shared by the admin's goal card and the goals shown to workers.
export function GoalProgressList({ startDate, endDate, today, progress }: { startDate: string; endDate: string; today: string; progress: GoalProgress[] }) {
  return (
    <>
      {today < startDate && <p className="muted">{`היעד יתחיל ב־${formatHebrewShortDate(startDate)}`}</p>}
      {today > endDate && <p className="muted">{`תקופת היעד הסתיימה ב־${formatHebrewShortDate(endDate)}`}</p>}
      <ul className="stack goal-progress-list">
        {progress.map(p => {
          const left = Math.max(p.goal - p.done, 0);
          const percent = Math.round((p.done / p.goal) * 100);
          const reached = p.done >= p.goal;
          return (
            <li key={p.unit} className="goal-progress">
              <strong>
                {left > 0 ? `נותרו ${formatQty(left)} ${UNIT_LABEL[p.unit]} עד ${formatHebrewShortDate(endDate)}` : `היעד של ${UNIT_LABEL[p.unit]} הושג 🎉`}
              </strong>
              <div className="progress-track" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={Math.max(100, percent)}>
                <div className={reached ? "progress-fill progress-fill--gold" : "progress-fill"} style={{ width: `${Math.min(100, percent)}%` }} />
              </div>
              <span className="muted">{`בוצעו ${formatQty(p.done)} מתוך ${formatQty(p.goal)} (${percent}%)`}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
