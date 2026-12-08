"use client";
import { ActionForm } from "@/components/action-form";
import { Fragment, useState } from "react";
import { formatHebrewDate } from "@/lib/dates";
import { maskNationalId } from "@/lib/privacy";
import { UNIT_LABEL, unitsPresent, type Unit } from "@/lib/units";
import type { XlsxSheet } from "@/lib/xlsx";
import { ResetPickerPassword } from "./reset-picker-password";
import { AddWorkerButton } from "./add-worker-button";
import { EditWorkerButton } from "./edit-worker-button";
import { StatusSelect } from "./status-select";
import { WORKER_STATUSES, WORKER_STATUS_LABEL, workerStatus, type WorkerCategory } from "@/lib/worker-status";
import { ShowArchivedToggle } from "./show-archived-toggle";
import { ChevronDownIcon } from "./icons";
import { DeleteRecordButton } from "./delete-record-button";
import { ExportExcelButton } from "./export-excel-button";
import { UserAvatar } from "./user-avatar";
import { InviteWorkerButton } from "./invite-worker-button";
import { CheckIcon } from "./icons";
import { EmployeeGoalButton, type EmployeeGoalView } from "./employee-goal-button";

export type EmployeeGoalsByUser = Record<number, EmployeeGoalView>;
export type GoalContext = { goals: EmployeeGoalsByUser; defaultDates: { startDate: string; endDate: string }; today: string };

export type WorkerRow = {
  id: number; name: string; email: string; phone: string; national_id: string | null; notes: string; role: "ADMIN" | "PICKER"; active: number; worker_category: WorkerCategory; avatar_version: string | null;
  date_of_birth: string | null; favorite_fruit: string;
  bank_account_holder: string; bank_number: string; bank_name: string; bank_branch_number: string; bank_branch_name: string; bank_account_number: string;
  signup_pending: number; email_verified_at: string | null; approved_at: string | null;
};
export type WorkerShiftRow = { id: number; date: string; start_time: string; end_time: string; status: string; farm: string; crop: string; lines: Array<{ quantity: number; unit: Unit }> };
export type ShiftsByUser = Record<number, { past: WorkerShiftRow[]; future: WorkerShiftRow[] }>;

const STATUS_LABEL: Record<string, string> = { DRAFT: "טיוטה", PUBLISHED: "פורסמה", COMPLETED: "הושלמה", CANCELLED: "בוטלה" };

function workerSheets(workers: WorkerRow[], shiftsByUser: ShiftsByUser): XlsxSheet[] {
  const shifts = workers.flatMap(worker => {
    const bucket = shiftsByUser[worker.id];
    return [...(bucket?.future ?? []), ...(bucket?.past ?? [])].map(shift => ({ worker, shift }));
  });
  const units = unitsPresent(shifts.map(({ shift }) => shift.lines));
  return [
    {
      name: "עובדים",
      header: ["מזהה", "שם", "תפקיד", "דוא״ל", "טלפון", "תעודת זהות", "תאריך לידה", "פרי אהוב", "מצב", "שם בעל החשבון", "מספר בנק", "שם בנק", "מספר סניף", "שם סניף", "מספר חשבון", "הערות"],
      rows: workers.map(row => [
        row.id, row.name, row.role === "ADMIN" ? "מנהל" : "עובד", row.email, row.phone, row.national_id,
        row.date_of_birth ? { date: row.date_of_birth } : null, row.favorite_fruit, WORKER_STATUS_LABEL[workerStatus(row)],
        row.bank_account_holder, row.bank_number, row.bank_name, row.bank_branch_number, row.bank_branch_name, row.bank_account_number, row.notes
      ])
    },
    {
      name: "משמרות",
      header: ["עובד", "תאריך", "שעת התחלה", "שעת סיום", "חקלאי", "גידול", "מצב", ...units.map(u => `כמות (${UNIT_LABEL[u]})`)],
      rows: shifts.map(({ worker, shift }) => [
        worker.name, { date: shift.date }, shift.start_time, shift.end_time, shift.farm, shift.crop, STATUS_LABEL[shift.status] ?? shift.status,
        ...units.map(u => {
          const lines = shift.lines.filter(l => l.unit === u);
          return lines.length ? lines.reduce((sum, l) => sum + l.quantity, 0) : null;
        })
      ])
    }
  ];
}


export function WorkersTable({ users, shiftsByUser, csrf, currentUserId, goalContext }: { users: WorkerRow[]; shiftsByUser: ShiftsByUser; csrf: string; currentUserId: number; goalContext: GoalContext }) {
  const goalButton = (row: WorkerRow) => row.role === "PICKER" && <EmployeeGoalButton csrf={csrf} userId={row.id} workerName={row.name} goal={goalContext.goals[row.id] ?? null} defaultDates={goalContext.defaultDates} today={goalContext.today} />;
  const [expanded, setExpanded] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const query = search.trim().toLowerCase();
  const visible = showArchived ? users : users.filter(row => Boolean(row.active) || Boolean(row.signup_pending));
  const filtered = query
    ? visible.filter(row => row.name.toLowerCase().includes(query) || row.email.toLowerCase().includes(query) || row.phone.toLowerCase().includes(query))
    : visible;

  return (
    <div className="stack">
      <div className="table-toolbar">
        <input className="input search-input" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="חיפוש לפי שם, דוא״ל או טלפון" aria-label="חיפוש עובדים" />
        <ShowArchivedToggle checked={showArchived} onChange={setShowArchived} />
        <InviteWorkerButton csrf={csrf} />
        <AddWorkerButton csrf={csrf} />
        {filtered.length > 0 && <ExportExcelButton fileName="עובדים" sheets={() => workerSheets(filtered, shiftsByUser)} />}
      </div>

      {filtered.length === 0 && <p className="muted">לא נמצאו עובדים</p>}

      {/* Mobile: scannable cards */}
      <div className="record-list mobile-only">
        {filtered.map(row => {
          const canExpand = row.role === "PICKER";
          const isOpen = canExpand && expanded === row.id;
          const shifts = shiftsByUser[row.id];
          return (
            <article className="record-card" key={row.id}>
              <div className="record-card-head">
                <UserAvatar userId={row.id} name={row.name} avatarVersion={row.avatar_version} />
                <div className="record-card-body">
                  <span className="record-card-name">{row.name}</span>
                  <div className="record-card-meta">
                    <span>{row.role === "ADMIN" ? "מנהל" : "עובד"}</span>
                    <span>·</span>
                    <span dir="ltr" className="ltr-field">{row.phone}</span>
                  </div>
                </div>
                {canExpand && (
                  <button type="button" className={`expand-btn${isOpen ? " is-open" : ""}`} aria-expanded={isOpen} aria-label={isOpen ? "סגירת פרטי עובד" : "פתיחת פרטי עובד"} onClick={() => setExpanded(isOpen ? null : row.id)}>
                    <ChevronDownIcon size={28} />
                  </button>
                )}
              </div>
              {row.signup_pending ? (
                <div className="record-card-actions">
                  <SignupStatus worker={row} />
                  <SignupActions csrf={csrf} worker={row} />
                </div>
              ) : (
                <div className="record-card-actions">
                  <WorkerStatus csrf={csrf} row={row} disabled={row.id === currentUserId} />
                  {goalButton(row)}
                  <EditWorkerButton csrf={csrf} worker={row} />
                  {row.role === "PICKER" && Boolean(row.active) && <ResetPickerPassword csrf={csrf} userId={row.id} />}
                </div>
              )}
              {isOpen && (
                <div className="record-card-details">
                  <WorkerDetails csrf={csrf} worker={row} past={shifts?.past ?? []} future={shifts?.future ?? []} />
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
            <tr><th aria-hidden="true"></th><th>מזהה</th><th>שם</th><th>תפקיד</th><th>דוא״ל</th><th>טלפון</th><th>מצב</th><th>פעולה</th></tr>
          </thead>
          <tbody>
            {filtered.map(row => {
              const canExpand = row.role === "PICKER";
              const isOpen = canExpand && expanded === row.id;
              const shifts = shiftsByUser[row.id];
              return (
                <Fragment key={row.id}>
                  <tr className={row.signup_pending ? "is-pending-signup" : undefined}>
                    <td>
                      {canExpand && (
                        <button type="button" className={`expand-btn${isOpen ? " is-open" : ""}`} aria-expanded={isOpen} aria-label={isOpen ? "סגירת פרטי עובד" : "פתיחת פרטי עובד"} onClick={() => setExpanded(isOpen ? null : row.id)}>
                          <ChevronDownIcon size={28} />
                        </button>
                      )}
                    </td>
                    <td><span dir="ltr" className="ltr-field">{row.id}</span></td>
                    <td><span className="avatar-name"><UserAvatar userId={row.id} name={row.name} avatarVersion={row.avatar_version} size="sm" /><span>{row.name}</span></span></td>
                    <td>{row.role === "ADMIN" ? "מנהל" : "עובד"}</td>
                    <td>{row.email}</td>
                    <td><span dir="ltr" className="ltr-field">{row.phone}</span></td>
                    <td>{row.signup_pending ? <SignupStatus worker={row} /> : <WorkerStatus csrf={csrf} row={row} disabled={row.id === currentUserId} />}</td>
                    <td>
                      <div className="actions-cell">
                        {row.signup_pending ? <SignupActions csrf={csrf} worker={row} /> : (
                          <>
                            {goalButton(row)}
                            <EditWorkerButton csrf={csrf} worker={row} />
                            {row.role === "PICKER" && Boolean(row.active) && <ResetPickerPassword csrf={csrf} userId={row.id} />}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="worker-expand-row">
                      <td colSpan={8}>
                        <WorkerDetails csrf={csrf} worker={row} past={shifts?.past ?? []} future={shifts?.future ?? []} />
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

function WorkerStatus({ csrf, row, disabled }: { csrf: string; row: WorkerRow; disabled: boolean }) {
  return <StatusSelect csrf={csrf} action="setWorkerStatus" idField="userId" id={row.id} status={workerStatus(row)} statuses={WORKER_STATUSES} labels={WORKER_STATUS_LABEL}
    inactiveConfirm="להעביר את העובד/ת ללא פעיל? האפליקציה תיסגר עבורו/ה." ariaLabel="מצב עובד" disabled={disabled} />;
}

function WorkerDetails({ csrf, worker, past, future }: { csrf: string; worker: WorkerRow; past: WorkerShiftRow[]; future: WorkerShiftRow[] }) {
  const { id, name, national_id: nationalId } = worker;
  const active = Boolean(worker.active);
  const hasBank = Boolean(worker.bank_number || worker.bank_account_number);
  return (
    <div className="sub-tables">
      <div className="stack">
        <h3>פרטים נוספים</h3>
        <p><strong>תעודת זהות: </strong>{nationalId ? <span dir="ltr" className="ltr-field">{maskNationalId(nationalId)}</span> : "חסרה (רשומה ותיקה)"}</p>
        <p><strong>תאריך לידה: </strong>{worker.date_of_birth ? formatHebrewDate(worker.date_of_birth) : <span className="muted">לא הוזן</span>}</p>
        <p><strong>פרי אהוב: </strong>{worker.favorite_fruit || <span className="muted">לא הוזן</span>}</p>
      </div>
      <div className="stack">
        <h3>פרטי חשבון בנק</h3>
        {hasBank ? (
          <>
            <p><strong>שם בעל החשבון: </strong>{worker.bank_account_holder}</p>
            <p><strong>בנק: </strong>{[worker.bank_number, worker.bank_name].filter(Boolean).join(" · ")}</p>
            <p><strong>סניף: </strong>{[worker.bank_branch_number, worker.bank_branch_name].filter(Boolean).join(" · ")}</p>
            <p><strong>מספר חשבון: </strong><span dir="ltr" className="ltr-field">{worker.bank_account_number}</span></p>
          </>
        ) : <p className="muted">העובד עדיין לא הזין פרטי חשבון</p>}
      </div>
      <ShiftsList title="משמרות עתידיות" rows={future} empty="אין שיבוצים עתידיים" />
      <ShiftsList title="משמרות קודמות" rows={past} empty="אין משמרות קודמות" />
      {!active && !worker.signup_pending && (
        <div className="actions">
          <DeleteRecordButton csrf={csrf} entity="USER" id={id} name={name} />
        </div>
      )}
    </div>
  );
}

/** מצב הרשמה עצמית: אימות דוא״ל ואישור מנהל. החשבון נפתח רק כששניהם הושלמו */
function SignupStatus({ worker }: { worker: WorkerRow }) {
  return (
    <div className="signup-status">
      <span className="tag warn">{worker.approved_at ? "אושר · ממתין לאימות דוא״ל" : "ממתין לאישור"}</span>
      {!worker.approved_at && <small className="muted">{worker.email_verified_at ? "הדוא״ל אומת" : "הדוא״ל טרם אומת"}</small>}
    </div>
  );
}

function SignupActions({ csrf, worker }: { csrf: string; worker: WorkerRow }) {
  return (
    <>
      {!worker.approved_at && (
        <ActionForm>
          <input type="hidden" name="csrf" value={csrf} />
          <input type="hidden" name="action" value="approveSignup" />
          <input type="hidden" name="userId" value={worker.id} />
          <button className="btn btn-sm btn-icon-leading" type="submit"><CheckIcon size={16} /> אישור</button>
        </ActionForm>
      )}
      <DeleteRecordButton csrf={csrf} entity="USER" id={worker.id} name={worker.name} label="דחייה" prompt={`לדחות את ההרשמה של "${worker.name}"? החשבון יימחק לצמיתות.`} />
    </>
  );
}

function ShiftsList({ title, rows, empty }: { title: string; rows: WorkerShiftRow[]; empty: string }) {
  return (
    <div className="stack">
      <h3>{title}</h3>
      {rows.length === 0 ? <p className="muted">{empty}</p> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>תאריך</th><th>שעות</th><th>חקלאי וגידול</th><th>מצב</th><th>כמות</th></tr></thead>
            <tbody>
              {rows.map(s => (
                <tr key={s.id}>
                  <td>{formatHebrewDate(s.date)}</td>
                  <td><span dir="ltr" className="ltr-field">{s.start_time}–{s.end_time}</span></td>
                  <td>{s.farm} · {s.crop}</td>
                  <td>{STATUS_LABEL[s.status] ?? s.status}</td>
                  <td>{s.lines.length ? s.lines.map((l, i) => <span key={i} className="unit-line">{l.quantity} {UNIT_LABEL[l.unit]}</span>) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
