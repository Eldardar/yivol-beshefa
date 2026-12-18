"use client";
import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { formatHebrewDate, formatHebrewDateTime, jerusalemInstant } from "@/lib/dates";
import { UNIT_LABEL, unitsPresent, type Unit } from "@/lib/units";
import type { XlsxSheet } from "@/lib/xlsx";
import { ExportExcelButton } from "./export-excel-button";
import { AddShiftButton } from "./add-shift-button";
import { EditShiftButton } from "./edit-shift-button";
import { AssignPickersButton } from "./assign-pickers-button";
import { AssignVehiclesButton } from "./assign-vehicles-button";
import { AssignmentPieChart } from "./assignment-pie-chart";
import { ChevronDownIcon, TrashIcon, AlertTriangleIcon } from "./icons";
import { LEADER_CONFLICT_MARKER, type Picker, type FarmOption, type PlantationFieldsByFarm } from "./shift-form";
import { Modal } from "./modal";
import { FinishReportPreview } from "./finish-report-preview";
import { AdminEmailsField } from "./admin-emails-field";
import { useAction } from "@/lib/use-action";
import { toast } from "./toaster";
import { formatMoney } from "@/lib/format";
import { unitAmount, type UnitPricing, type UnitPricingByField } from "@/lib/pricing";

export type ShiftRow = { id: number; date: string; start_time: string; end_time: string; status: string; notes: string; farm_id: number; plantation_field_id: number; leader_id: number | null; leader: string; farm: string; farm_email: string; fruit_type: string; picker_count: number; team_leader_details: string; actual_start_time: string | null; actual_end_time: string | null; completion_notes: string };
export type UnitInfo = { unit: Unit; goal: number; produced: number | null };
export type UnitsByShift = Record<number, UnitInfo[]>;
export type PickerNamesByShift = Record<number, string[]>;
export type PickerIdsByShift = Record<number, number[]>;
export type PickerHoursByShift = Record<number, Array<{ name: string; startTime: string | null; endTime: string | null; selfReportedAt?: string | null; quantities: Array<{ unit: Unit; quantity: number }> }>>;
export type VehiclesByShift = Record<number, Array<{ number: string; name: string }>>;
export type VehicleIdsByShift = Record<number, number[]>;
export type RatedUnitsByField = Record<number, Unit[]>;
export type UnitRatesByField = UnitPricingByField;
export type CompanyRatesByField = Record<number, Partial<Record<Unit, number>>>;
export type PersonalGoalUnitsByShift = Record<number, Unit[]>;

function toMinutes(time: string): number {
  const [h, m] = time.split(":");
  return Number(h) * 60 + Number(m);
}

function hoursBetween(startTime: string | null, endTime: string | null): number | null {
  if (!startTime || !endTime) return null;
  let minutes = toMinutes(endTime) - toMinutes(startTime);
  if (minutes < 0) minutes += 24 * 60;
  return minutes / 60;
}

function pickerEarnings(quantities: Array<{ unit: Unit; quantity: number }>, rates: Partial<Record<Unit, UnitPricing>>): number | null {
  let total = 0;
  let rated = false;
  for (const q of quantities) {
    const rate = rates[q.unit];
    if (rate != null) { total += unitAmount(rate, q.quantity); rated = true; }
  }
  return rated ? total : null;
}

function totalsByUnit(pickerHours: Array<{ quantities: Array<{ unit: Unit; quantity: number }> }>): Array<{ unit: Unit; quantity: number }> {
  const totals = new Map<Unit, number>();
  for (const p of pickerHours) {
    for (const q of p.quantities) totals.set(q.unit, (totals.get(q.unit) ?? 0) + q.quantity);
  }
  return Array.from(totals, ([unit, quantity]) => ({ unit, quantity }));
}

function totalEarnings(pickerHours: Array<{ quantities: Array<{ unit: Unit; quantity: number }> }>, rates: Partial<Record<Unit, UnitPricing>>): number {
  let total = 0;
  for (const p of pickerHours) {
    for (const q of p.quantities) {
      const rate = rates[q.unit];
      if (rate != null) total += unitAmount(rate, q.quantity);
    }
  }
  return total;
}

const STATUS_LABEL: Record<string, string> = { DRAFT: "טיוטה", PUBLISHED: "פורסמה", COMPLETED: "הושלמה", CANCELLED: "בוטלה" };
const STATUS_TAG: Record<string, string> = { DRAFT: "warn", PUBLISHED: "", COMPLETED: "info", CANCELLED: "bad" };

function exportSheets(shifts: ShiftRow[], unitsByShift: UnitsByShift, pickerHoursByShift: PickerHoursByShift, unitRatesByField: UnitRatesByField): XlsxSheet[] {
  const goalUnits = unitsPresent(shifts.map(row => unitsByShift[row.id]));
  const pickerRows = shifts.flatMap(row => (pickerHoursByShift[row.id] ?? []).map(picker => ({ row, picker })));
  const pickerUnits = unitsPresent(pickerRows.map(({ picker }) => picker.quantities));
  let grandTotal = 0;
  const shiftRows = shifts.map(row => {
    const units = unitsByShift[row.id] ?? [];
    const total = totalEarnings(pickerHoursByShift[row.id] ?? [], unitRatesByField[row.plantation_field_id] ?? {});
    grandTotal += total;
    return [
      { date: row.date }, row.start_time, row.end_time, row.farm, row.fruit_type, row.leader, row.picker_count,
      ...goalUnits.flatMap(u => {
        const entry = units.find(e => e.unit === u);
        return [entry?.goal, entry?.produced];
      }),
      STATUS_LABEL[row.status] ?? row.status,
      { money: total }
    ];
  });
  return [
    {
      name: "משמרות",
      header: ["תאריך", "התחלה", "סיום", "חקלאי", "גידול", "מוביל משמרת", "קוטפים", ...goalUnits.flatMap(u => [`יעד (${UNIT_LABEL[u]})`, `בפועל (${UNIT_LABEL[u]})`]), "מצב", "סה\"כ"],
      rows: shiftRows,
      footer: ["סה\"כ", ...Array<null>(7 + goalUnits.length * 2).fill(null), { money: grandTotal }]
    },
    {
      name: "קוטפים",
      header: ["תאריך", "חקלאי", "גידול", "שם", "התחלה", "סיום", "שעות", "דיווח עצמי", ...pickerUnits.map(u => `כמות (${UNIT_LABEL[u]})`), "ש\"ח לשעה", "סה\"כ הכנסה"],
      rows: pickerRows.map(({ row, picker }) => {
        const hours = hoursBetween(picker.startTime, picker.endTime);
        const earnings = pickerEarnings(picker.quantities, unitRatesByField[row.plantation_field_id] ?? {});
        return [
          { date: row.date }, row.farm, row.fruit_type, picker.name, picker.startTime, picker.endTime,
          hours != null ? Math.round(hours * 100) / 100 : null,
          picker.selfReportedAt ? formatHebrewDateTime(picker.selfReportedAt) : null,
          ...pickerUnits.map(u => picker.quantities.find(q => q.unit === u)?.quantity),
          earnings != null && hours ? { money: earnings / hours } : null,
          earnings != null ? { money: earnings } : null
        ];
      })
    }
  ];
}

// Units pickers reported quantities in that have no pay rate on the field. The shift's own goal units are
// exempt — a goal unit only tracks the shift's target and doesn't need a rate.
function unratedUnits(units: UnitInfo[], pickerHours: PickerHoursByShift[number], plantationFieldId: number, ratedUnitsByField: RatedUnitsByField): Unit[] {
  const rated = ratedUnitsByField[plantationFieldId] ?? [];
  const goalUnits = units.map(u => u.unit);
  return unitsPresent(pickerHours.map(p => p.quantities)).filter(u => !rated.includes(u) && !goalUnits.includes(u));
}

// Colors a unit's goal/result line by its achievement, once its result is entered.
function goalResultClass(unit: UnitInfo): string {
  if (unit.goal <= 0 || unit.produced == null) return "";
  return unit.produced >= unit.goal ? "goal-cell--met" : "goal-cell--missed";
}

function UnratedUnitsWarning({ units }: { units: Unit[] }) {
  if (units.length === 0) return null;
  const title = units.length === 1
    ? "יש להגדיר תעריף ליחידה זו בעמוד ניהול חקלאים"
    : "יש להגדיר תעריפים ליחידות אלו בעמוד ניהול חקלאים";
  return <span className="warn-icon" title={title} aria-label={title} role="img"><AlertTriangleIcon size={18} /></span>;
}

export function ShiftsTable({
  shifts,
  pickers,
  farms,
  plantationFieldsByFarm,
  unitsByShift,
  ratedUnitsByField,
  unitRatesByField,
  companyRatesByField,
  pickerNamesByShift,
  pickerIdsByShift,
  pickerHoursByShift,
  vehiclesByShift,
  vehicleIdsByShift,
  personalGoalUnitsByShift,
  csrf,
  readOnly = false,
  initialExpanded = null,
  exportFileName
}: {
  shifts: ShiftRow[];
  pickers: Picker[];
  farms: FarmOption[];
  plantationFieldsByFarm: PlantationFieldsByFarm;
  unitsByShift: UnitsByShift;
  ratedUnitsByField: RatedUnitsByField;
  unitRatesByField: UnitRatesByField;
  companyRatesByField: CompanyRatesByField;
  pickerNamesByShift: PickerNamesByShift;
  pickerIdsByShift: PickerIdsByShift;
  pickerHoursByShift: PickerHoursByShift;
  vehiclesByShift: VehiclesByShift;
  vehicleIdsByShift: VehicleIdsByShift;
  personalGoalUnitsByShift: PersonalGoalUnitsByShift;
  csrf: string;
  readOnly?: boolean;
  initialExpanded?: number | null;
  exportFileName?: string;
}) {
  const [expanded, setExpanded] = useState<number | null>(initialExpanded);

  // Returning from a shift's report page: bring the expanded shift into view.
  // Both the mobile and desktop layouts are rendered, so pick the visible one.
  useEffect(() => {
    if (initialExpanded == null) return;
    const target = Array.from(document.querySelectorAll<HTMLElement>(`[data-shift-id="${initialExpanded}"]`)).find(el => el.offsetParent !== null);
    target?.scrollIntoView({ block: "center" });
  }, [initialExpanded]);
  const [search, setSearch] = useState("");
  const [showCancelled, setShowCancelled] = useState(false);
  // Moment the "future only" toggle was switched on; null when off.
  const [futureSince, setFutureSince] = useState<number | null>(null);

  const query = search.trim().toLowerCase();
  const filtered = shifts
    .filter(row => showCancelled || row.status !== "CANCELLED")
    .filter(row => futureSince == null || jerusalemInstant(row.date, row.start_time).getTime() > futureSince)
    .filter(row =>
      !query || row.farm.toLowerCase().includes(query) || row.fruit_type.toLowerCase().includes(query) || row.leader.toLowerCase().includes(query) || formatHebrewDate(row.date).includes(query)
    );

  return (
    <div className="stack">
      {!readOnly && (
        <div className="table-toolbar">
          <input className="input search-input" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="חיפוש לפי חקלאי, גידול או מוביל משמרת" aria-label="חיפוש משמרות" />
          <label className="switch-row">
            <span className="switch">
              <input type="checkbox" checked={showCancelled} onChange={e => setShowCancelled(e.target.checked)} />
              <span className="switch-track" aria-hidden="true" />
            </span>
            <span>הצג משמרות מבוטלות</span>
          </label>
          <label className="switch-row">
            <span className="switch">
              <input type="checkbox" checked={futureSince != null} onChange={e => setFutureSince(e.target.checked ? Date.now() : null)} />
              <span className="switch-track" aria-hidden="true" />
            </span>
            <span>הצג משמרות עתידיות בלבד</span>
          </label>
          <AddShiftButton csrf={csrf} pickers={pickers} farms={farms} plantationFieldsByFarm={plantationFieldsByFarm} />
        </div>
      )}

      {exportFileName && filtered.length > 0 && (
        <ExportExcelButton fileName={exportFileName} sheets={() => exportSheets(filtered, unitsByShift, pickerHoursByShift, unitRatesByField)} />
      )}

      {filtered.length === 0 && <p className="muted">לא נמצאו משמרות</p>}

      {/* Mobile: scannable cards */}
      <div className="record-list mobile-only">
        {filtered.map(row => {
          const isOpen = expanded === row.id;
          const units = unitsByShift[row.id] ?? [];
          const unrated = unratedUnits(units, pickerHoursByShift[row.id] ?? [], row.plantation_field_id, ratedUnitsByField);
          return (
            <article className="record-card" key={row.id} data-shift-id={row.id}>
              <div className="record-card-head">
                <div className="record-card-body">
                  <span className="record-card-name">{formatHebrewDate(row.date)} · <span dir="ltr" className="ltr-field">{row.start_time}–{row.end_time}</span></span>
                  <div className="record-card-meta">
                    <span>{row.farm} · {row.fruit_type}</span>
                    <span>·</span>
                    <span>{row.leader}</span>
                  </div>
                  <span className="actions-cell">
                    <span className={`tag ${STATUS_TAG[row.status] ?? ""}`}>{STATUS_LABEL[row.status] ?? row.status}</span>
                    <UnratedUnitsWarning units={unrated} />
                  </span>
                </div>
                <button type="button" className={`expand-btn${isOpen ? " is-open" : ""}`} aria-expanded={isOpen} aria-label={isOpen ? "סגירת פרטי משמרת" : "פתיחת פרטי משמרת"} onClick={() => setExpanded(isOpen ? null : row.id)}>
                  <ChevronDownIcon size={28} />
                </button>
              </div>
              {readOnly ? (
                <div className="record-card-actions">
                  <span className="record-card-total">{formatMoney(totalEarnings(pickerHoursByShift[row.id] ?? [], unitRatesByField[row.plantation_field_id] ?? {}))}</span>
                </div>
              ) : (
                <div className="record-card-actions">
                  <RowActions row={row} csrf={csrf} pickers={pickers} farms={farms} plantationFieldsByFarm={plantationFieldsByFarm} pickerIdsByShift={pickerIdsByShift} vehicleIdsByShift={vehicleIdsByShift} unitsByShift={unitsByShift} personalGoalUnitsByShift={personalGoalUnitsByShift} pickerHoursByShift={pickerHoursByShift} />
                </div>
              )}
              {isOpen && (
                <div className="record-card-details">
                  <ShiftDetails units={units} pickerNames={pickerNamesByShift[row.id] ?? []} totalPickers={pickers.length} pickerHours={pickerHoursByShift[row.id] ?? []} unitRates={unitRatesByField[row.plantation_field_id] ?? {}} companyRates={companyRatesByField[row.plantation_field_id] ?? {}} vehicles={vehiclesByShift[row.id] ?? []} notes={row.notes} plannedStart={row.start_time} plannedEnd={row.end_time} actualStart={row.actual_start_time} actualEnd={row.actual_end_time} completionNotes={row.completion_notes} teamLeaderDetails={row.team_leader_details} completedEditButton={!readOnly && row.status === "COMPLETED" ? <CompletedEditButton row={row} csrf={csrf} pickers={pickers} farms={farms} plantationFieldsByFarm={plantationFieldsByFarm} pickerIdsByShift={pickerIdsByShift} vehicleIdsByShift={vehicleIdsByShift} unitsByShift={unitsByShift} personalGoalUnitsByShift={personalGoalUnitsByShift} /> : undefined} />
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* Desktop: data table */}
      <div className="table-wrap desktop-only">
        <table className="table">
          <thead>
            <tr><th aria-hidden="true"></th><th>תאריך</th><th>חקלאי וגידול</th><th>מוביל משמרת</th><th>קוטפים</th><th>יעד / בפועל</th><th>מצב</th><th>{readOnly ? "סה\"כ" : "פעולות"}</th></tr>
          </thead>
          <tbody>
            {filtered.map(row => {
              const isOpen = expanded === row.id;
              const units = unitsByShift[row.id] ?? [];
              const unrated = unratedUnits(units, pickerHoursByShift[row.id] ?? [], row.plantation_field_id, ratedUnitsByField);
              return (
                <Fragment key={row.id}>
                  <tr data-shift-id={row.id}>
                    <td>
                      <button type="button" className={`expand-btn${isOpen ? " is-open" : ""}`} aria-expanded={isOpen} aria-label={isOpen ? "סגירת פרטי משמרת" : "פתיחת פרטי משמרת"} onClick={() => setExpanded(isOpen ? null : row.id)}>
                        <ChevronDownIcon size={28} />
                      </button>
                    </td>
                    <td>
                      <span className="cell-main">{formatHebrewDate(row.date)}</span>
                      <span className="cell-sub"><span dir="ltr" className="ltr-field">{row.start_time}–{row.end_time}</span></span>
                    </td>
                    <td>{row.farm} · {row.fruit_type}</td>
                    <td>{row.leader}</td>
                    <td>{row.picker_count}</td>
                    <td>
                      {units.length ? units.map(u => (
                        <span key={u.unit} className={`unit-line ${goalResultClass(u)}`}>
                          <span dir="ltr" className="ltr-field">{u.produced ?? "—"}/{u.goal}</span> {UNIT_LABEL[u.unit]}
                        </span>
                      )) : "—"}
                      {unrated.length > 0 && <> <UnratedUnitsWarning units={unrated} /></>}
                    </td>
                    <td><span className={`tag ${STATUS_TAG[row.status] ?? ""}`}>{STATUS_LABEL[row.status] ?? row.status}</span></td>
                    <td>
                      {readOnly ? (
                        formatMoney(totalEarnings(pickerHoursByShift[row.id] ?? [], unitRatesByField[row.plantation_field_id] ?? {}))
                      ) : (
                        <div className="actions-cell">
                          <RowActions row={row} csrf={csrf} pickers={pickers} farms={farms} plantationFieldsByFarm={plantationFieldsByFarm} pickerIdsByShift={pickerIdsByShift} vehicleIdsByShift={vehicleIdsByShift} unitsByShift={unitsByShift} personalGoalUnitsByShift={personalGoalUnitsByShift} pickerHoursByShift={pickerHoursByShift} />
                        </div>
                      )}
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="worker-expand-row">
                      <td colSpan={8}>
                        <ShiftDetails units={units} pickerNames={pickerNamesByShift[row.id] ?? []} totalPickers={pickers.length} pickerHours={pickerHoursByShift[row.id] ?? []} unitRates={unitRatesByField[row.plantation_field_id] ?? {}} companyRates={companyRatesByField[row.plantation_field_id] ?? {}} vehicles={vehiclesByShift[row.id] ?? []} notes={row.notes} plannedStart={row.start_time} plannedEnd={row.end_time} actualStart={row.actual_start_time} actualEnd={row.actual_end_time} completionNotes={row.completion_notes} teamLeaderDetails={row.team_leader_details} completedEditButton={!readOnly && row.status === "COMPLETED" ? <CompletedEditButton row={row} csrf={csrf} pickers={pickers} farms={farms} plantationFieldsByFarm={plantationFieldsByFarm} pickerIdsByShift={pickerIdsByShift} vehicleIdsByShift={vehicleIdsByShift} unitsByShift={unitsByShift} personalGoalUnitsByShift={personalGoalUnitsByShift} /> : undefined} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RowActions({
  row,
  csrf,
  pickers,
  farms,
  plantationFieldsByFarm,
  pickerIdsByShift,
  vehicleIdsByShift,
  unitsByShift,
  personalGoalUnitsByShift,
  pickerHoursByShift
}: {
  row: ShiftRow;
  csrf: string;
  pickers: Picker[];
  farms: FarmOption[];
  plantationFieldsByFarm: PlantationFieldsByFarm;
  pickerIdsByShift: PickerIdsByShift;
  vehicleIdsByShift: VehicleIdsByShift;
  unitsByShift: UnitsByShift;
  personalGoalUnitsByShift: PersonalGoalUnitsByShift;
  pickerHoursByShift: PickerHoursByShift;
}) {
  const editable = ["DRAFT", "PUBLISHED"].includes(row.status);
  return (
    <>
      {editable && <AssignPickersButton shiftId={row.id} leaderId={row.leader_id} date={row.date} csrf={csrf} />}
      {editable && <AssignVehiclesButton shiftId={row.id} csrf={csrf} />}
      {editable && (
        <EditShiftButton
          csrf={csrf}
          pickers={pickers}
          farms={farms}
          plantationFieldsByFarm={plantationFieldsByFarm}
          shift={{ id: row.id, date: row.date, start_time: row.start_time, end_time: row.end_time, farm_id: row.farm_id, plantation_field_id: row.plantation_field_id, leader_id: row.leader_id, leader_name: row.leader, notes: row.notes }}
          existingPickerIds={pickerIdsByShift[row.id] ?? []}
          existingVehicleIds={vehicleIdsByShift[row.id] ?? []}
          existingGoals={(unitsByShift[row.id] ?? []).map(u => ({ value: u.goal, unit: u.unit, actual: u.produced }))}
          existingPersonalGoalUnits={personalGoalUnitsByShift[row.id] ?? []}
        />
      )}
      {row.status === "PUBLISHED" && <Link className="btn btn-sm secondary" href={`/leader/${row.id}`}>דוח</Link>}
      {row.status === "DRAFT" && <Transition csrf={csrf} id={row.id} target="PUBLISHED" label="פרסום" />}
      {row.status === "PUBLISHED" && (
        <>
          <CompleteShiftButton csrf={csrf} id={row.id} units={unitsByShift[row.id] ?? []} workerTotals={totalsByUnit(pickerHoursByShift[row.id] ?? [])} plannedStart={row.start_time} plannedEnd={row.end_time} farmEmail={row.farm_email} />
          <Transition csrf={csrf} id={row.id} target="DRAFT" label="החזרה לטיוטה" />
        </>
      )}
      {!["COMPLETED", "CANCELLED"].includes(row.status) && <Transition csrf={csrf} id={row.id} target="CANCELLED" label="ביטול משמרת" icon={<TrashIcon size={18} />} danger />}
      {row.status === "CANCELLED" && <Transition csrf={csrf} id={row.id} target="DRAFT" label="שחזור לטיוטה" />}
    </>
  );
}

function CompletedEditButton({
  row,
  csrf,
  pickers,
  farms,
  plantationFieldsByFarm,
  pickerIdsByShift,
  vehicleIdsByShift,
  unitsByShift,
  personalGoalUnitsByShift
}: {
  row: ShiftRow;
  csrf: string;
  pickers: Picker[];
  farms: FarmOption[];
  plantationFieldsByFarm: PlantationFieldsByFarm;
  pickerIdsByShift: PickerIdsByShift;
  vehicleIdsByShift: VehicleIdsByShift;
  unitsByShift: UnitsByShift;
  personalGoalUnitsByShift: PersonalGoalUnitsByShift;
}) {
  return (
    <>
      <EditShiftButton
        csrf={csrf}
        pickers={pickers}
        farms={farms}
        plantationFieldsByFarm={plantationFieldsByFarm}
        shift={{ id: row.id, date: row.date, start_time: row.start_time, end_time: row.end_time, farm_id: row.farm_id, plantation_field_id: row.plantation_field_id, leader_id: row.leader_id, leader_name: row.leader, notes: row.notes, status: row.status }}
        existingPickerIds={pickerIdsByShift[row.id] ?? []}
        existingVehicleIds={vehicleIdsByShift[row.id] ?? []}
        existingGoals={(unitsByShift[row.id] ?? []).map(u => ({ value: u.goal, unit: u.unit, actual: u.produced }))}
        existingPersonalGoalUnits={personalGoalUnitsByShift[row.id] ?? []}
      />
      <AssignPickersButton shiftId={row.id} leaderId={row.leader_id} date={row.date} csrf={csrf} />
      <AssignVehiclesButton shiftId={row.id} csrf={csrf} />
      <Link className="btn btn-sm secondary" title="עריכת דיווח קוטפים" href={`/leader/${row.id}`}>דוח</Link>
    </>
  );
}

function ShiftDetails({ units, pickerNames, totalPickers, pickerHours, unitRates, companyRates, vehicles, notes, plannedStart, plannedEnd, actualStart, actualEnd, completionNotes, teamLeaderDetails, completedEditButton }: { units: UnitInfo[]; pickerNames: string[]; totalPickers: number; pickerHours: Array<{ name: string; startTime: string | null; endTime: string | null; selfReportedAt?: string | null; quantities: Array<{ unit: Unit; quantity: number }> }>; unitRates: Partial<Record<Unit, UnitPricing>>; companyRates: Partial<Record<Unit, number>>; vehicles: Array<{ number: string; name: string }>; notes: string; plannedStart: string; plannedEnd: string; actualStart: string | null; actualEnd: string | null; completionNotes: string; teamLeaderDetails: string; completedEditButton?: React.ReactNode }) {
  return (
    <div className="sub-tables">
      <div className="stack">
        <h3>יעד ותפוקה</h3>
        {units.length === 0 ? <p className="muted">לא הוגדר יעד</p> : (
          <ul>{units.map(u => <li key={u.unit}><span dir="ltr" className="ltr-field">{u.produced ?? "—"}/{u.goal}</span> {UNIT_LABEL[u.unit]}</li>)}</ul>
        )}
      </div>
      <CompanyRevenue units={units} companyRates={companyRates} />
      <div className="stack">
        <h3>קוטפים משובצים</h3>
        <div className="worker-assignment">
          {pickerNames.length === 0 ? <p className="muted">לא שובצו קוטפים</p> : (
            <ol className="numbered-list">{pickerNames.map((name, i) => <li key={`${name}-${i}`}>{name}</li>)}</ol>
          )}
          {totalPickers > 0 && <AssignmentPieChart assigned={pickerNames.length} total={totalPickers} />}
        </div>
      </div>
      <div className="stack">
        <h3>רכבים</h3>
        {vehicles.length === 0 ? <p className="muted">לא שובצו רכבים</p> : <p>{vehicles.map(v => `${v.number} · ${v.name}`).join(" · ")}</p>}
      </div>
      <div className="stack">
        <h3>שעות משמרת</h3>
        <p>מתוכנן: <span dir="ltr" className="ltr-field">{plannedStart}–{plannedEnd}</span></p>
        {actualStart && actualEnd && <p>בפועל: <span dir="ltr" className="ltr-field">{actualStart}–{actualEnd}</span></p>}
        {pickerHours.length === 0 ? <p className="muted">טרם דווחו שעות בפועל</p> : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>#</th><th>שם</th><th>שעות</th><th>דיווח עצמי</th><th>כמות תוצרת</th><th>ש&quot;ח לשעה</th><th>סה&quot;כ הכנסה</th></tr>
              </thead>
              <tbody>
                {(() => {
                  const maxEarnings = pickerHours.reduce((max, p) => {
                    const e = pickerEarnings(p.quantities, unitRates);
                    return e != null && e > max ? e : max;
                  }, 0);
                  return pickerHours.map((p, i) => {
                    const hours = hoursBetween(p.startTime, p.endTime);
                    const earnings = pickerEarnings(p.quantities, unitRates);
                    const perHour = earnings != null && hours ? earnings / hours : null;
                    const isTopEarner = earnings != null && earnings > 0 && earnings === maxEarnings;
                    return (
                      <tr key={`${p.name}-${i}`}>
                        <td>{i + 1}</td>
                        <td>{p.name}</td>
                        <td>{p.startTime && p.endTime ? <span dir="ltr" className="ltr-field">{p.startTime}–{p.endTime}</span> : <span className="muted">טרם דווח</span>}</td>
                        <td>{p.selfReportedAt ? <span title="מולא על ידי העובד">{formatHebrewDateTime(p.selfReportedAt)}</span> : <span className="muted">לא מולא</span>}</td>
                        <td>
                          {p.quantities.length === 0 ? "—" : p.quantities.map(q => (
                            <span key={q.unit} className="unit-line">
                              <span dir="ltr" className="ltr-field">{q.quantity}</span> {UNIT_LABEL[q.unit]}
                            </span>
                          ))}
                        </td>
                        <td>{perHour != null ? formatMoney(perHour) : "—"}</td>
                        <td>{earnings != null ? formatMoney(earnings) : "—"}{isTopEarner && <span title="הכנסה גבוהה ביותר במשמרת" aria-label="הכנסה גבוהה ביותר במשמרת"> 👑</span>}</td>
                      </tr>
                    );
                  });
                })()}
              </tbody>
              <tfoot>
                <tr className="totals-row">
                  <td colSpan={4}>סה&quot;כ</td>
                  <td>
                    {totalsByUnit(pickerHours).length === 0 ? "—" : totalsByUnit(pickerHours).map(t => (
                      <span key={t.unit} className="unit-line">
                        <span dir="ltr" className="ltr-field">{t.quantity}</span> {UNIT_LABEL[t.unit]}
                      </span>
                    ))}
                  </td>
                  <td></td>
                  <td>{formatMoney(totalEarnings(pickerHours, unitRates))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
      {teamLeaderDetails && (
        <div className="stack">
          <h3>הערות מוביל המשמרת</h3>
          <p>{teamLeaderDetails}</p>
        </div>
      )}
      {notes && (
        <div className="stack">
          <h3>הערות</h3>
          <p>{notes}</p>
        </div>
      )}
      {completionNotes && (
        <div className="stack">
          <h3>הערות סיום משמרת</h3>
          <p style={{ whiteSpace: "pre-line" }}>{completionNotes}</p>
        </div>
      )}
      {completedEditButton && (
        <div className="stack">
          <h3 className="inline-icon-text"><AlertTriangleIcon size={18} className="warn-icon" /><span>עריכת משמרת</span></h3>
          <div className="record-card-actions">{completedEditButton}</div>
        </div>
      )}
    </div>
  );
}

function Transition({ csrf, id, target, label, danger, icon }: { csrf: string; id: number; target: string; label: string; danger?: boolean; icon?: React.ReactNode }) {
  const { run, busy } = useAction();
  const [conflict, setConflict] = useState<{ message: string; formData: FormData } | null>(null);

  async function submit(formData: FormData) {
    const result = await run(formData);
    if (result.ok) return;
    if (result.error.includes(LEADER_CONFLICT_MARKER)) setConflict({ message: result.error, formData });
    else toast(result.error, "error");
  }

  function confirmConflict() {
    if (!conflict) return;
    conflict.formData.set("overrideLeaderConflict", "1");
    const formData = conflict.formData;
    setConflict(null);
    void submit(formData);
  }

  return (
    <>
      <form onSubmit={e => { e.preventDefault(); void submit(new FormData(e.currentTarget)); }}>
        <input type="hidden" name="csrf" value={csrf} />
        <input type="hidden" name="action" value="shiftTransition" />
        <input type="hidden" name="shiftId" value={id} />
        <input type="hidden" name="target" value={target} />
        {icon ? (
          <button className={`icon-btn${danger ? " danger" : ""}`} title={label} aria-label={label} disabled={busy}>{icon}</button>
        ) : (
          <button className={`btn btn-sm${danger ? " danger" : " secondary"}`} disabled={busy}>{label}</button>
        )}
      </form>
      {conflict && (
        <Modal title="שיבוץ כפול למוביל המשמרת" onClose={() => setConflict(null)}>
          <div className="stack">
            <p role="alert">{conflict.message}</p>
            <p>לבצע את הפעולה בכל זאת?</p>
            <div className="actions">
              <button type="button" className="btn" disabled={busy} onClick={confirmConflict}>{busy ? "מבצע…" : "ביצוע בכל זאת"}</button>
              <button type="button" className="btn secondary" disabled={busy} onClick={() => setConflict(null)}>ביטול</button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

function CompleteShiftButton({ csrf, id, units, workerTotals, plannedStart, plannedEnd, farmEmail }: { csrf: string; id: number; units: UnitInfo[]; workerTotals: Array<{ unit: Unit; quantity: number }>; plannedStart: string; plannedEnd: string; farmEmail: string }) {
  const [open, setOpen] = useState(false);
  const { run, busy } = useAction();
  const [values, setValues] = useState<Record<string, string>>({});
  const [actualStart, setActualStart] = useState(plannedStart);
  const [actualEnd, setActualEnd] = useState(plannedEnd);
  const [notes, setNotes] = useState("");
  const [sendReport, setSendReport] = useState(false);
  const [error, setError] = useState("");

  function openModal() {
    setValues(Object.fromEntries(units.map(u => [u.unit, ""])));
    setActualStart(plannedStart);
    setActualEnd(plannedEnd);
    setNotes("");
    setSendReport(false);
    setError("");
    setOpen(true);
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError("");
    const reportEmails = new FormData(e.currentTarget).getAll("reportEmail").map(String);
    if (sendReport && reportEmails.length === 0) {
      setError("יש להזין לפחות כתובת דוא״ל אחת לשליחת הדוח לחקלאי");
      return;
    }
    const formData = new FormData();
    formData.set("csrf", csrf);
    formData.set("action", "shiftTransition");
    formData.set("shiftId", String(id));
    formData.set("target", "COMPLETED");
    for (const u of units) {
      formData.append("resultUnit", u.unit);
      formData.append("resultQty", values[u.unit] ?? "");
    }
    formData.set("actualStartTime", actualStart);
    formData.set("actualEndTime", actualEnd);
    formData.set("completionNotes", notes);
    if (sendReport) {
      formData.set("sendReport", "1");
      for (const email of reportEmails) formData.append("reportEmail", email);
    }
    const result = await run(formData);
    if (result.ok) setOpen(false);
    else setError(result.error);
  }

  return (
    <>
      <button type="button" className="btn btn-sm secondary" onClick={openModal}>סיום</button>
      {open && (
        <Modal title="תוצאה סופית של המשמרת" onClose={() => setOpen(false)} wide={sendReport}>
          <form className="stack" onSubmit={submit}>
            {error && <p className="alert" role="alert">{error}</p>}
            <p>נא להזין את התוצאה הסופית של המשמרת — הכמות שהושגה בפועל — באותן יחידות מידה שנקבעו ביעד.</p>
            {units.map(u => (
              <div className="field" key={u.unit}>
                <label htmlFor={`result-${id}-${u.unit}`}>{UNIT_LABEL[u.unit]} (יעד: <span dir="ltr" className="ltr-field">{u.goal}</span>)</label>
                <input
                  className="input"
                  id={`result-${id}-${u.unit}`}
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={values[u.unit] ?? ""}
                  onChange={e => setValues(v => ({ ...v, [u.unit]: e.target.value }))}
                />
              </div>
            ))}
            <p className="muted">
              סה&quot;כ תוצאות העובדים במשמרת:{" "}
              {workerTotals.length === 0 ? "—" : workerTotals.map((t, i) => (
                <Fragment key={t.unit}>
                  {i > 0 && ", "}
                  <span dir="ltr" className="ltr-field">{t.quantity}</span> {UNIT_LABEL[t.unit]}
                </Fragment>
              ))}
            </p>
            <div className="finish-times">
              <div className="field">
                <label htmlFor={`actual-start-${id}`}>שעת התחלה בפועל</label>
                <input className="input" id={`actual-start-${id}`} type="time" required value={actualStart} onChange={e => setActualStart(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor={`actual-end-${id}`}>שעת סיום בפועל</label>
                <input className="input" id={`actual-end-${id}`} type="time" required value={actualEnd} onChange={e => setActualEnd(e.target.value)} />
              </div>
            </div>
            <div className="field">
              <label htmlFor={`finish-notes-${id}`}>הערות</label>
              <textarea className="input" id={`finish-notes-${id}`} rows={3} maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)} placeholder="יופיעו בדוח הסיכום לחקלאי, אם יישלח" />
            </div>
            <label className="checkbox-row">
              <input type="checkbox" checked={sendReport} onChange={e => setSendReport(e.target.checked)} />
              <span>שליחת דוח סיכום לחקלאי</span>
            </label>
            {sendReport && (
              <>
                <details className="status-section report-section" open>
                  <summary>הדוח שיישלח לחקלאי</summary>
                  <FinishReportPreview
                    csrf={csrf}
                    shiftId={id}
                    actualStartTime={actualStart}
                    actualEndTime={actualEnd}
                    notes={notes}
                    results={units.map(u => ({ unit: u.unit, result: values[u.unit] ?? "" }))}
                  />
                </details>
                <div className="field">
                  <span className="field-label">שליחה לכתובות</span>
                  <AdminEmailsField initial={farmEmail ? [farmEmail] : []} name="reportEmail" max={10} />
                </div>
              </>
            )}
            <div className="actions">
              <button type="submit" className="btn" disabled={busy}>{busy ? "מבצע…" : sendReport ? "סיום משמרת ושליחת הדוח" : "סיום משמרת"}</button>
              <button type="button" className="btn secondary" disabled={busy} onClick={() => setOpen(false)}>ביטול</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

// הכנסת החברה מהמשמרת: התוצאה הסופית שהמנהל הזין בסיום המשמרת × הכנסת החברה ליחידה בחלקה
function CompanyRevenue({ units, companyRates }: { units: UnitInfo[]; companyRates: Partial<Record<Unit, number>> }) {
  const finals = units.filter(u => u.produced != null);
  const lines = finals.map(u => {
    const rate = companyRates[u.unit];
    return { unit: u.unit, quantity: u.produced!, rate, amount: rate != null ? rate * u.produced! : null };
  });
  const total = lines.reduce((sum, l) => sum + (l.amount ?? 0), 0);
  return (
    <div className="stack">
      <h3>הכנסת החברה</h3>
      {finals.length === 0 ? <p className="muted">תחושב לאחר הזנת התוצאה הסופית בסיום המשמרת</p> : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>יחידה</th><th>תוצאה סופית</th><th>הכנסה ליחידה</th><th>סה&quot;כ</th></tr>
            </thead>
            <tbody>
              {lines.map(l => (
                <tr key={l.unit}>
                  <td>{UNIT_LABEL[l.unit]}</td>
                  <td><span dir="ltr" className="ltr-field">{l.quantity}</span></td>
                  <td>{l.rate != null ? formatMoney(l.rate) : <span className="muted" title="לא הוגדרה הכנסת החברה ליחידה זו בחלקה">—</span>}</td>
                  <td>{l.amount != null ? formatMoney(l.amount) : "—"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="totals-row"><td colSpan={3}>סה&quot;כ הכנסת החברה</td><td>{formatMoney(total)}</td></tr>
            </tfoot>
          </table>
        </div>
      )}
      {lines.some(l => l.rate == null) && <p className="muted">ליחידות ללא &quot;הכנסת החברה ליחידה&quot; בחלקה אין הכנסה בחישוב — ניתן להגדיר אותה בעמוד ניהול חקלאים.</p>}
    </div>
  );
}
