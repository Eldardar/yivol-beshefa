"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { UnitLines } from "./unit-lines";
import { UNITS } from "@/lib/units";
import { formatHebrewShortDate } from "@/lib/dates";
import { GoalProgressList, type GoalProgress } from "./goal-progress-list";

export function AdminGoal({ name, showToWorkers, startDate, endDate, today, progress, csrf }: { name: string; showToWorkers: boolean; startDate: string; endDate: string; today: string; progress: GoalProgress[]; csrf: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(progress.length === 0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(payload: { name: string; showToWorkers: boolean; startDate: string; endDate: string; goals: Array<{ unit: string; goal: string }> } | { clear: true }) {
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/admin/goal", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...payload, csrf })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "השמירה נכשלה");
      setEditing("clear" in payload);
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
    save({ name: String(form.get("name") ?? ""), showToWorkers: form.get("showToWorkers") === "on", startDate: String(form.get("startDate")), endDate: String(form.get("endDate")), goals: values.map((goal, i) => ({ unit: units[i] ?? "", goal })) });
  }

  return (
    <section className="card stack">
      <h2>{name || "היעד שלי"}{progress.length > 0 && ` · ${formatHebrewShortDate(startDate)}–${formatHebrewShortDate(endDate)}`}</h2>
      {!editing && progress.length > 0 && <p className="muted">{showToWorkers ? "מוצג לעובדים בעמוד הראשי" : "לא מוצג לעובדים"}</p>}
      {editing ? (
        <form className="stack" onSubmit={handleSubmit}>
          <label className="field">
            <span>שם היעד</span>
            <input className="input" name="name" defaultValue={name} maxLength={80} placeholder="למשל: קטיף אבוקדו לנובמבר" />
          </label>
          <div className="goal-dates">
            <label className="field">
              <span>מתאריך</span>
              <input className="input" type="date" name="startDate" defaultValue={startDate} required />
            </label>
            <label className="field">
              <span>עד תאריך</span>
              <input className="input" type="date" name="endDate" defaultValue={endDate} required />
            </label>
          </div>
          <UnitLines
            valueName="goalQty"
            unitName="goalUnit"
            initial={progress.map(p => ({ value: p.goal, unit: p.unit }))}
            addLabel="הוספת יחידת מידה"
            valueLabel="יעד"
            unitLabel="יחידת מידה"
            units={UNITS}
          />
          <label className="checkbox-row">
            <input type="checkbox" name="showToWorkers" defaultChecked={showToWorkers} />
            <span>להציג את היעד לעובדים בעמוד הראשי</span>
          </label>
          {error && <p className="alert" role="alert">{error}</p>}
          <div className="actions">
            <button className="btn" disabled={busy}>שמירה</button>
            {progress.length > 0 && <button type="button" className="btn secondary" onClick={() => { setEditing(false); setError(""); }}>ביטול</button>}
          </div>
        </form>
      ) : (
        <>
          <GoalProgressList startDate={startDate} endDate={endDate} today={today} progress={progress} />
          {error && <p className="alert" role="alert">{error}</p>}
          <div className="actions">
            <button type="button" className="btn secondary" onClick={() => setEditing(true)}>עריכת יעד</button>
            <button type="button" className="btn secondary" disabled={busy} onClick={() => save({ clear: true })}>ניקוי יעד</button>
          </div>
        </>
      )}
    </section>
  );
}
