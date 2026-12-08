"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "./modal";
import { TargetIcon } from "./icons";
import { UnitLines } from "./unit-lines";
import { UNITS } from "@/lib/units";
import { formatHebrewShortDate } from "@/lib/dates";
import { GoalProgressList, type GoalProgress } from "./goal-progress-list";

export type EmployeeGoalView = { name: string; startDate: string; endDate: string; progress: GoalProgress[] };

// The target button in the workers list: opens a modal to set, edit or clear the worker's personal goal.
export function EmployeeGoalButton({ csrf, userId, workerName, goal, defaultDates, today }: { csrf: string; userId: number; workerName: string; goal: EmployeeGoalView | null; defaultDates: { startDate: string; endDate: string }; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(!goal);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const label = goal ? `יעד אישי: ${goal.name || "ללא שם"}` : "הגדרת יעד אישי";

  function close() { setOpen(false); setError(""); }

  async function save(payload: { name: string; startDate: string; endDate: string; goals: Array<{ unit: string; goal: string }> } | { clear: true }) {
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/admin/employee-goal", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...payload, userId, csrf })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "השמירה נכשלה");
      setEditing("clear" in payload);
      close();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "השמירה נכשלה");
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const values = form.getAll("goalQty").map(String);
    const units = form.getAll("goalUnit").map(String);
    save({ name: String(form.get("name") ?? ""), startDate: String(form.get("startDate")), endDate: String(form.get("endDate")), goals: values.map((value, i) => ({ unit: units[i] ?? "", goal: value })) });
  }

  const dates = goal ? { startDate: goal.startDate, endDate: goal.endDate } : defaultDates;

  return (
    <>
      <button type="button" className={`icon-btn${goal ? " is-set" : ""}`} title={label} aria-label={label} onClick={() => { setEditing(!goal); setOpen(true); }}>
        <TargetIcon size={18} />
      </button>
      {open && (
        <Modal title={`יעד אישי ל${workerName}`} onClose={close}>
          {editing ? (
            <form className="stack" onSubmit={handleSubmit}>
              <label className="field">
                <span>שם היעד</span>
                <input className="input" name="name" defaultValue={goal?.name ?? ""} maxLength={80} placeholder="למשל: קטיף אבוקדו לדצמבר" />
              </label>
              <div className="goal-dates">
                <label className="field">
                  <span>מתאריך</span>
                  <input className="input" type="date" name="startDate" defaultValue={dates.startDate} required />
                </label>
                <label className="field">
                  <span>עד תאריך</span>
                  <input className="input" type="date" name="endDate" defaultValue={dates.endDate} required />
                </label>
              </div>
              <UnitLines
                valueName="goalQty"
                unitName="goalUnit"
                initial={goal?.progress.map(p => ({ value: p.goal, unit: p.unit })) ?? []}
                addLabel="הוספת יחידת מידה"
                valueLabel="יעד"
                unitLabel="יחידת מידה"
                units={UNITS}
              />
              <p className="muted">היעד יוצג לעובד בעמוד הראשי ובראש עמוד המשמרות.</p>
              {error && <p className="alert" role="alert">{error}</p>}
              <div className="actions">
                <button className="btn" disabled={busy}>שמירה</button>
                <button type="button" className="btn secondary" onClick={() => (goal ? (setEditing(false), setError("")) : close())}>ביטול</button>
              </div>
            </form>
          ) : goal && (
            <div className="stack">
              <h3>{`${goal.name || "יעד אישי"} · ${formatHebrewShortDate(goal.startDate)}–${formatHebrewShortDate(goal.endDate)}`}</h3>
              <GoalProgressList startDate={goal.startDate} endDate={goal.endDate} today={today} progress={goal.progress} />
              {error && <p className="alert" role="alert">{error}</p>}
              <div className="actions">
                <button type="button" className="btn secondary" onClick={() => setEditing(true)}>עריכת יעד</button>
                <button type="button" className="btn secondary" disabled={busy} onClick={() => save({ clear: true })}>ניקוי יעד</button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
