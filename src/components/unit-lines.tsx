"use client";
import { useState } from "react";
import { REPORT_UNITS, UNIT_LABEL, type Unit } from "@/lib/units";
import { XIcon, PlusIcon } from "./icons";

type Line = { key: number; value: number | string; unit: Unit | "" };
let nextKey = 0;
const makeLine = (value: number | string = "", unit: Unit | "" = ""): Line => ({ key: nextKey++, value, unit });

// optional: lines may be left blank (no `required`), so a partly filled form can still be saved.
// autoValues: units whose quantity is computed elsewhere (e.g. paid hours from the shift times) — their quantity field is shown disabled and submitted via a hidden input.
export function UnitLines({ valueName, unitName, initial, addLabel, valueLabel, unitLabel, units = REPORT_UNITS, autoValues, optional = false }: { valueName: string; unitName: string; initial: Array<{ value: number; unit: Unit }>; addLabel: string; valueLabel?: string; unitLabel?: string; units?: readonly Unit[]; autoValues?: Partial<Record<Unit, number | null>>; optional?: boolean }) {
  const [lines, setLines] = useState<Line[]>(() => (initial.length ? initial.map((l) => makeLine(l.value, l.unit)) : [makeLine()]));

  return (
    <div className="stack">
      {lines.map((line, i) => (
        <div className="unit-entry" key={line.key}>
          {line.unit && autoValues && line.unit in autoValues ? (
            <>
              <input type="hidden" name={valueName} value={autoValues[line.unit] ?? ""} />
              <input className="input" aria-label={valueLabel} type="number" disabled value={autoValues[line.unit] ?? ""} placeholder="מחושב אוטומטית" title="מחושב אוטומטית לפי שעות ההתחלה והסיום" />
            </>
          ) : (
            <input className="input" name={valueName} aria-label={valueLabel} type="number" min="0" step="0.01" required={!optional} value={line.value}
              onChange={(e) => setLines(lines.map((l, j) => (j === i ? { ...l, value: e.target.value } : l)))} />
          )}
          <select className="input" name={unitName} aria-label={unitLabel} required={!optional} value={line.unit}
            onChange={(e) => setLines(lines.map((l, j) => (j === i ? { ...l, unit: e.target.value as Unit } : l)))}>
            <option value="" disabled={!optional}>נא לבחור</option>
            {units.map((u) => <option value={u} key={u}>{UNIT_LABEL[u]}</option>)}
          </select>
          {lines.length > 1 && (
            <button type="button" className="icon-btn unit-entry-remove" aria-label="הסרת שורה" onClick={() => setLines(lines.filter((_, j) => j !== i))}><XIcon size={18} /></button>
          )}
          {i === lines.length - 1 && (
            <button type="button" className="icon-btn-circle unit-entry-add" aria-label={addLabel} onClick={() => setLines([...lines, makeLine()])}><PlusIcon size={18} /></button>
          )}
        </div>
      ))}
    </div>
  );
}
