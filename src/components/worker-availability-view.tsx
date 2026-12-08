"use client";
import { DayNumber } from "./calendar-outside-days";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { WorkerPicker, type WorkerOption } from "./worker-picker";
import { UserAvatar } from "./user-avatar";
import { CalendarMonthNav } from "./calendar-month-nav";
import { Modal } from "./modal";
import { formatHebrewDate } from "@/lib/dates";

export type { WorkerOption } from "./worker-picker";

type Status = "AVAILABLE" | "MAYBE" | "UNAVAILABLE";
export type AvailabilityDay = { date: string; day: number; weekday: number; isToday: boolean; isPast: boolean; outside?: boolean };
export type AvailabilityMonth = { key: string; label: string; days: AvailabilityDay[] };
export type AvailabilityByWorker = Record<number, Record<string, Status>>;
export type NamedWorker = { id: number; name: string; avatar_version?: string | null };
export type AvailabilityOverviewDay = {
  date: string;
  day: number;
  weekday: number;
  isToday: boolean;
  outside?: boolean;
  workersByStatus: { available: NamedWorker[]; maybe: NamedWorker[]; unavailable: NamedWorker[]; noResponse: NamedWorker[] };
};
export type AvailabilityOverview = { year: number; month: number; label: string; days: AvailabilityOverviewDay[] };

const WEEKDAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי"];
const OPTIONS: { status: Status; label: string; className: string }[] = [
  { status: "AVAILABLE", label: "רוצה לעבוד", className: "status-option--available" },
  { status: "MAYBE", label: "אולי יש לי תוכניות אחרות", className: "status-option--maybe" },
  { status: "UNAVAILABLE", label: "מנוחה", className: "status-option--unavailable" }
];
const OVERVIEW_SECTIONS: { key: keyof AvailabilityOverviewDay["workersByStatus"]; label: string; pillClass: string }[] = [
  { key: "available", label: "רוצה לעבוד", pillClass: "count-pill--available" },
  { key: "maybe", label: "אולי", pillClass: "count-pill--maybe" },
  { key: "unavailable", label: "מנוחה", pillClass: "count-pill--unavailable" },
  { key: "noResponse", label: "לא ענו", pillClass: "count-pill--none" }
];

export function AvailabilityOverviewCalendar({ year, month, label, days }: { year: number; month: number; label: string; days: AvailabilityOverviewDay[] }) {
  const [selected, setSelected] = useState<AvailabilityOverviewDay | null>(null);

  return (
    <section className="calendar-month">
      <CalendarMonthNav year={year} month={month} basePath="/admin/shifts/availability" />
      <div className="calendar" role="grid" aria-label={`תצוגת זמינות חודשית ל${label}`}>
        {WEEKDAYS.map(weekday => <div className="calendar-head" key={weekday} role="columnheader">{weekday}</div>)}
        {days.map(d => (
          <div className={`calendar-day${d.isToday ? " calendar-day--today" : ""}${d.outside ? " calendar-day--outside" : ""}`} key={d.date} role="gridcell">
            <button type="button" className="calendar-day-trigger" onClick={() => setSelected(d)} aria-haspopup="dialog">
              <DayNumber date={d.date} />
              <div className="calendar-day-counts">
                {OVERVIEW_SECTIONS.map(section => (
                  <span className={`count-pill ${section.pillClass}`} key={section.key}>{section.label}: {d.workersByStatus[section.key].length}</span>
                ))}
              </div>
            </button>
          </div>
        ))}
      </div>
      {selected && (
        <Modal title={`זמינות ל${formatHebrewDate(selected.date)}`} onClose={() => setSelected(null)}>
          <div className="stack">
            {OVERVIEW_SECTIONS.map(section => {
              const list = selected.workersByStatus[section.key];
              return (
                <details className="status-section" key={section.key}>
                  <summary>{section.label} ({list.length})</summary>
                  {list.length === 0 ? (
                    <p className="muted">אין עובדים</p>
                  ) : (
                    <div className="status-worker-list">
                      {list.map(w => (
                        <div className="status-worker-row" key={w.id}>
                          <UserAvatar userId={w.id} name={w.name} avatarVersion={w.avatar_version} />
                          <span>{w.name}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </details>
              );
            })}
          </div>
        </Modal>
      )}
    </section>
  );
}

function WorkerAvailabilityCalendar({
  worker,
  months,
  initialMap,
  csrf
}: {
  worker: WorkerOption;
  months: AvailabilityMonth[];
  initialMap: Record<string, Status>;
  csrf: string;
}) {
  const router = useRouter();
  // A date can show in two months (end of one, start of the next); both cells share its draft.
  const days = [...new Map(months.flatMap(m => m.days.filter(d => d.weekday !== 6)).map(d => [d.date, d])).values()];
  const [map, setMap] = useState<Record<string, Status | null>>(() => Object.fromEntries(days.map(d => [d.date, initialMap[d.date] ?? null])));
  const [draft, setDraft] = useState<Record<string, Status | null>>(map);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const todayRef = useRef<HTMLDivElement>(null);

  // Opening a worker lands on the current week rather than the oldest month at the top.
  useEffect(() => {
    todayRef.current?.scrollIntoView({ block: "center" });
  }, []);

  const dirty = days.some(d => (draft[d.date] ?? null) !== (map[d.date] ?? null));

  function toggle(date: string, status: Status) {
    setDraft(prev => ({ ...prev, [date]: prev[date] === status ? null : status }));
  }

  function cancel() {
    setDraft(map);
    setError("");
  }

  async function save() {
    const entries = days
      .filter(d => (draft[d.date] ?? null) !== (map[d.date] ?? null))
      .map(d => ({ date: d.date, status: draft[d.date] ?? null }));
    if (entries.length === 0) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/availability", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId: worker.id, entries, csrf })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "השמירה נכשלה");
      setMap(draft);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "השמירה נכשלה");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      {error && <p className="alert" role="alert">{error}</p>}
      {months.map(month => {
        const monthDays = month.days.filter(d => d.weekday !== 6);
        return (
          <section className="calendar-month" key={month.key}>
            <strong className="calendar-month-label">{month.label}</strong>
            <div className="calendar" role="grid" aria-label={`זמינות ${worker.name} ל${month.label}`}>
              {WEEKDAYS.map(weekday => <div className="calendar-head" key={weekday} role="columnheader">{weekday}</div>)}
              {monthDays.map(d => {
                // Past days stay dimmed but remain editable for admins (e.g. backfilling a newly added worker).
                const status = draft[d.date] ?? null;
                const statusClass = status ? ` calendar-day--${status.toLowerCase()}` : "";
                const pastClass = d.isPast ? " calendar-day--past" : "";
                return (
                  <div ref={d.isToday && !d.outside ? todayRef : undefined} className={`calendar-day${statusClass}${pastClass}${d.isToday ? " calendar-day--today" : ""}${d.outside ? " calendar-day--outside" : ""}`} key={d.date} role="gridcell">
                    <DayNumber date={d.date} />
                    <div className="status-options" role="radiogroup" aria-label={`זמינות ל-${d.day} ב${month.label}`}>
                      {OPTIONS.map(opt => (
                        <button
                          type="button"
                          key={opt.status}
                          className={`status-option ${opt.className}${status === opt.status ? " is-selected" : ""}`}
                          role="radio"
                          aria-checked={status === opt.status}
                          disabled={busy}
                          onClick={() => toggle(d.date, opt.status)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
      <div className="actions">
        <button type="button" className="btn" onClick={save} disabled={!dirty || busy}>{busy ? "שומר…" : "שמירת שינויים"}</button>
        <button type="button" className="btn secondary" onClick={cancel} disabled={!dirty || busy}>ביטול</button>
      </div>
    </div>
  );
}

export function WorkerAvailabilityView({
  workers,
  months,
  availabilityByWorker,
  csrf,
  overview
}: {
  workers: WorkerOption[];
  months: AvailabilityMonth[];
  availabilityByWorker: AvailabilityByWorker;
  csrf: string;
  overview: AvailabilityOverview;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = workers.find(w => w.id === selectedId) ?? null;

  return (
    <div className="stack">
      <WorkerPicker workers={workers} selected={selected} onSelect={w => setSelectedId(w?.id ?? null)} />

      {selected ? (
        <WorkerAvailabilityCalendar
          key={selected.id}
          worker={selected}
          months={months}
          initialMap={availabilityByWorker[selected.id] ?? {}}
          csrf={csrf}
        />
      ) : (
        <AvailabilityOverviewCalendar year={overview.year} month={overview.month} label={overview.label} days={overview.days} />
      )}
    </div>
  );
}
