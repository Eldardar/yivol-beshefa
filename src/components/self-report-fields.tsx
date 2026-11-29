"use client";
import { useState } from "react";
import { UnitLines } from "./unit-lines";
import { paidHours } from "@/lib/hours";
import type { Unit } from "@/lib/units";

const TIME = /^\d{2}:\d{2}$/;

// Actual start/end times plus result lines; a "שעות שכר" line takes its quantity from the times.
export function SelfReportFields({ initialStart, initialEnd, initialQuantities, units }: { initialStart: string; initialEnd: string; initialQuantities: Array<{ value: number; unit: Unit }>; units: readonly Unit[] }) {
  const [start, setStart] = useState(initialStart);
  const [end, setEnd] = useState(initialEnd);
  const hours = TIME.test(start) && TIME.test(end) ? paidHours(start, end) : null;

  return (
    <>
      <div className="time-pair">
        <div className="field"><label htmlFor="report-hours-start">שעת התחלה בפועל</label><input className="input" id="report-hours-start" type="time" name="hoursStart" required value={start} onChange={e => setStart(e.target.value)} /></div>
        <div className="field"><label htmlFor="report-hours-end">שעת סיום בפועל</label><input className="input" id="report-hours-end" type="time" name="hoursEnd" required value={end} onChange={e => setEnd(e.target.value)} /></div>
      </div>
      <div className="field">
        <span>תוצאה (הכמות שהושגה בפועל)</span>
        <UnitLines
          valueName="qty"
          unitName="unit"
          initial={initialQuantities}
          addLabel="הוספת שורת דיווח נוספת"
          valueLabel="כמות"
          unitLabel="יחידת מידה"
          units={units}
          autoValues={{ HOURS: hours }}
        />
      </div>
    </>
  );
}
