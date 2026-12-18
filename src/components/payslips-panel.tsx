"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "./modal";
import { toast } from "./toaster";
import { keepScrollForReload } from "./keep-scroll";
import { AlertTriangleIcon, DownloadIcon, EyeIcon, PencilIcon, PlusIcon, TrashIcon } from "./icons";
import { formatMoney } from "@/lib/format";
import { MARITAL_NAME, type Adjustment, type MaritalStatus, type PayrollRates, type WorkerPayroll } from "@/lib/payslip";
import type { Employer, PayslipInputs, PayslipMonthRow } from "@/lib/services/payslips";

type Props = {
  csrf: string;
  period: string;
  monthLabel: string;
  rows: PayslipMonthRow[];
  employer: Employer;
  rates: PayrollRates;
  ratesAreDefault: boolean;
};

const NETWORK_ERROR = "שגיאת תקשורת, נסו שוב";

function usePost(csrf: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function post(body: Record<string, unknown>, success: string): Promise<boolean> {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/payslips", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ csrf, ...body }) });
      const data = await res.json().catch(() => null) as { error?: string } | null;
      if (!res.ok) { toast(data?.error ?? "הפעולה נכשלה", "error"); return false; }
      toast(success);
      keepScrollForReload();
      router.refresh();
      return true;
    } catch {
      toast(NETWORK_ERROR, "error");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { post, busy };
}

const pdfHref = (period: string, userId?: number) => `/api/admin/payslips/pdf?period=${period}${userId ? `&user=${userId}` : ""}`;

export function PayslipsPanel({ csrf, period, monthLabel, rows, employer, rates, ratesAreDefault }: Props) {
  const { post, busy } = usePost(csrf);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [modal, setModal] = useState<{ kind: "employer" } | { kind: "rates" } | { kind: "worker" | "inputs"; row: PayslipMonthRow } | null>(null);
  const close = () => setModal(null);

  const drafts = rows.filter(r => !r.issued);
  const issuedCount = rows.length - drafts.length;
  const totals = useMemo(() => rows.reduce((t, r) => ({
    gross: t.gross + r.draft.gross, netToPay: t.netToPay + (r.issued ? r.issued.netToPay : r.draft.netToPay), cost: t.cost + r.draft.employer.totalCost,
  }), { gross: 0, netToPay: 0, cost: 0 }), [rows]);
  const selectedDrafts = drafts.filter(r => selected.has(r.userId)).map(r => r.userId);

  function toggle(id: number) {
    setSelected(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }

  async function issue(ids: number[]) {
    if (!ids.length) return;
    const ok = await post({ action: "issue", period, userIds: ids }, ids.length === 1 ? "התלוש הונפק" : `${ids.length} תלושים הונפקו`);
    if (ok) setSelected(new Set());
  }

  return (
    <div className="stack">
      {!employer.name && (
        <div className="alert alert-warn" role="status">
          <span>כדי להנפיק תלושים צריך למלא את פרטי המעסיק (שם, תיק ניכויים ועוד).</span>
        </div>
      )}
      {ratesAreDefault && (
        <div className="alert alert-warn" role="status">
          <span>לא נשמרו שיעורי מס וביטוח לאומי לשנת {period.slice(0, 4)} — מוצגים שיעורי {2026}. כדאי לעדכן אותם לפני ההנפקה.</span>
        </div>
      )}

      <div className="payslips-actions">
        <button type="button" className="btn secondary btn-sm" onClick={() => setModal({ kind: "employer" })}>פרטי מעסיק</button>
        <button type="button" className="btn secondary btn-sm" onClick={() => setModal({ kind: "rates" })}>שיעורי {period.slice(0, 4)}</button>
        {issuedCount > 0 && (
          <a className="btn secondary btn-sm btn-icon-leading" href={`${pdfHref(period)}&download=1`}><DownloadIcon size={16} /><span>כל התלושים שהונפקו (PDF)</span></a>
        )}
        <button type="button" className="btn btn-sm" disabled={busy || !selectedDrafts.length} onClick={() => issue(selectedDrafts)}>
          הנפקת המסומנים{selectedDrafts.length ? ` (${selectedDrafts.length})` : ""}
        </button>
      </div>

      <div className="kpi-grid payslips-kpis">
        <article className="kpi-card"><span className="kpi-label">עובדים · {monthLabel}</span><div className="metric">{rows.length}</div><span className="kpi-sublabel">{issuedCount} הונפקו</span></article>
        <article className="kpi-card"><span className="kpi-label">ברוטו</span><div className="metric">{formatMoney(Math.round(totals.gross))}</div></article>
        <article className="kpi-card"><span className="kpi-label">נטו לתשלום</span><div className="metric">{formatMoney(Math.round(totals.netToPay))}</div></article>
        <article className="kpi-card"><span className="kpi-label">עלות מעסיק</span><div className="metric">{formatMoney(Math.round(totals.cost))}</div></article>
      </div>

      {rows.length === 0 ? (
        <p className="muted">אין משמרות שהתקיימו ב{monthLabel}.</p>
      ) : (
        <div className="table-wrap">
          <table className="table payslips-table">
            <thead>
              <tr>
                <th aria-label="בחירה">
                  <input type="checkbox" aria-label="סימון כל הטיוטות" checked={drafts.length > 0 && selectedDrafts.length === drafts.length}
                    onChange={e => setSelected(e.target.checked ? new Set(drafts.map(r => r.userId)) : new Set())} disabled={!drafts.length} />
                </th>
                <th>עובד/ת</th><th>ימים</th><th>שעות</th><th>ברוטו</th><th>ניכויי חובה</th><th>ניכויי רשות</th><th>נטו לתשלום</th><th>סטטוס</th><th>פעולות</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => {
                const c = r.draft;
                return (
                  <tr key={r.userId}>
                    <td>{!r.issued && <input type="checkbox" aria-label={`סימון ${r.name}`} checked={selected.has(r.userId)} onChange={() => toggle(r.userId)} />}</td>
                    <td>
                      <span className="cell-main">{r.name}</span>
                      {r.missing.length > 0 && !r.issued && <span className="cell-sub payslip-missing"><AlertTriangleIcon size={13} /> חסר: {r.missing.join(", ")}</span>}
                      {c.info.unratedQuantities > 0 && !r.issued && <span className="cell-sub payslip-missing"><AlertTriangleIcon size={13} /> {c.info.unratedQuantities} דיווחים ללא תעריף</span>}
                    </td>
                    <td>{c.info.days}</td>
                    <td>{c.info.hours}</td>
                    <td>{formatMoney(r.issued ? r.issued.gross : c.gross)}</td>
                    <td>{formatMoney(c.mandatoryTotal)}</td>
                    <td>{formatMoney(c.voluntaryTotal)}</td>
                    <td><strong>{formatMoney(r.issued ? r.issued.netToPay : c.netToPay)}</strong></td>
                    <td>{r.issued ? <span className="tag">הונפק</span> : <span className="tag dim">טיוטה</span>}</td>
                    <td>
                      <div className="actions-cell">
                        <a className="btn btn-sm secondary btn-icon-leading" href={pdfHref(period, r.userId)} target="_blank" rel="noopener"><EyeIcon size={16} /><span>PDF</span></a>
                        {!r.issued && <button type="button" className="btn btn-sm secondary btn-icon-leading" onClick={() => setModal({ kind: "inputs", row: r })}><PencilIcon size={16} /><span>ניכויים ותוספות</span></button>}
                        <button type="button" className="btn btn-sm secondary" onClick={() => setModal({ kind: "worker", row: r })}>פרטי שכר</button>
                        {r.issued
                          ? <button type="button" className="btn btn-sm danger" disabled={busy} onClick={() => { if (confirm(`לבטל את הנפקת התלוש של ${r.name}? התלוש יחזור לטיוטה ויחושב מחדש.`)) void post({ action: "unissue", period, userId: r.userId }, "ההנפקה בוטלה"); }}>ביטול הנפקה</button>
                          : <button type="button" className="btn btn-sm" disabled={busy} onClick={() => issue([r.userId])}>הנפקה</button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted payslips-footnote">
        תלוש שהונפק נשמר כפי שהוא, ושינויים במשמרות אחר כך לא משנים אותו. המס מחושב במצטבר מתלושי השנה שהונפקו, ויתרות החופש והמחלה ממשיכות מהתלוש הקודם — לכן כדאי להנפיק לפי סדר החודשים.
      </p>

      {modal?.kind === "employer" && <EmployerModal employer={employer} post={post} busy={busy} onClose={close} />}
      {modal?.kind === "rates" && <RatesModal rates={rates} post={post} busy={busy} onClose={close} />}
      {modal?.kind === "worker" && <WorkerModal row={modal.row} post={post} busy={busy} onClose={close} />}
      {modal?.kind === "inputs" && <InputsModal row={modal.row} period={period} post={post} busy={busy} onClose={close} />}
    </div>
  );
}

type PostFn = (body: Record<string, unknown>, success: string) => Promise<boolean>;

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}

function ModalActions({ busy, onClose, onSave }: { busy: boolean; onClose: () => void; onSave: () => void }) {
  return (
    <div className="actions">
      <button type="button" className="btn" disabled={busy} onClick={onSave}>{busy ? "שומר…" : "שמירה"}</button>
      <button type="button" className="btn secondary" disabled={busy} onClick={onClose}>ביטול</button>
    </div>
  );
}

const EMPLOYER_FIELDS: Array<[keyof Employer, string, string?]> = [
  ["name", "שם החברה"],
  ["address", "כתובת"],
  ["deductionsFile", "תיק ניכויים"],
  ["nationalInsuranceFile", "תיק ביטוח לאומי (ב.ל)"],
  ["taxFile", "מספר במס הכנסה (מ.ה)"],
  ["corporateNumber", "מספר תאגיד (ח.פ.)"],
  ["preparedBy", "בוצע ע\"י", "מופיע בתחתית התלוש"],
];

function EmployerModal({ employer, post, busy, onClose }: { employer: Employer; post: PostFn; busy: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState(employer);
  return (
    <Modal title="פרטי מעסיק" onClose={onClose}>
      <div className="stack">
        <div className="payslip-form-grid">
          {EMPLOYER_FIELDS.map(([key, label, hint]) => (
            <Field key={key} label={label} hint={hint}>
              <input className="input" value={draft[key]} maxLength={key === "name" || key === "preparedBy" ? 100 : key === "address" ? 200 : 30}
                onChange={e => setDraft({ ...draft, [key]: e.target.value })} />
            </Field>
          ))}
        </div>
        <ModalActions busy={busy} onClose={onClose} onSave={async () => { if (await post({ action: "employer", employer: draft }, "פרטי המעסיק נשמרו")) onClose(); }} />
      </div>
    </Modal>
  );
}

type RateKey = Exclude<keyof PayrollRates, "year" | "taxBrackets" | "minimumWage">;
const RATE_FIELDS: Array<[RateKey, string]> = [
  ["creditPointMonthly", "שווי נקודת זיכוי לחודש (₪)"],
  ["blReducedThreshold", "מדרגה מופחתת ב\"ל (₪ לחודש)"],
  ["blMaxIncome", "הכנסה מרבית חייבת ב\"ל (₪)"],
  ["employeeBlReducedPct", "ב\"ל עובד — שיעור מופחת %"],
  ["employeeBlFullPct", "ב\"ל עובד — שיעור מלא %"],
  ["employeeHealthReducedPct", "דמי בריאות — שיעור מופחת %"],
  ["employeeHealthFullPct", "דמי בריאות — שיעור מלא %"],
  ["employerBlReducedPct", "ב\"ל מעסיק — שיעור מופחת %"],
  ["employerBlFullPct", "ב\"ל מעסיק — שיעור מלא %"],
  ["standardDays", "ימי תקן בחודש"],
  ["standardHours", "שעות תקן בחודש"],
  ["vacationDaysPerYear", "ימי חופשה בשנה"],
  ["sickDaysPerMonth", "ימי מחלה לחודש"],
  ["pensionCreditPct", "זיכוי על הפקדה לפנסיה %"],
  ["pensionCreditSalaryCap", "תקרת שכר לזיכוי פנסיה (₪)"],
];

function RatesModal({ rates, post, busy, onClose }: { rates: PayrollRates; post: PostFn; busy: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState(() => ({
    values: Object.fromEntries(RATE_FIELDS.map(([k]) => [k, String(rates[k])])) as Record<RateKey, string>,
    brackets: rates.taxBrackets.map(b => ({ upTo: b.upTo === null ? "" : String(b.upTo), rate: String(b.rate) })),
    minimumWage: rates.minimumWage.map(w => ({ fromMonth: String(w.fromMonth), monthly: String(w.monthly), hourly: String(w.hourly) })),
  }));
  async function save() {
    const payload = {
      year: rates.year,
      ...Object.fromEntries(RATE_FIELDS.map(([k]) => [k, Number(draft.values[k])])),
      taxBrackets: draft.brackets.map((b, i) => ({ upTo: i === draft.brackets.length - 1 ? null : Number(b.upTo), rate: Number(b.rate) })),
      minimumWage: draft.minimumWage.map(w => ({ fromMonth: Number(w.fromMonth), monthly: Number(w.monthly), hourly: Number(w.hourly) })),
    };
    if (await post({ action: "rates", rates: payload }, `השיעורים לשנת ${rates.year} נשמרו`)) onClose();
  }
  return (
    <Modal title={`שיעורי מס, ביטוח לאומי ושכר מינימום · ${rates.year}`} onClose={onClose} wide>
      <div className="stack">
        <h3>מדרגות מס הכנסה (חודשיות)</h3>
        <div className="payslip-rows">
          {draft.brackets.map((b, i) => (
            <div key={i} className="payslip-row">
              <Field label={i === draft.brackets.length - 1 ? "מעל" : "עד (₪)"}>
                <input className="input" inputMode="decimal" value={i === draft.brackets.length - 1 ? "ללא תקרה" : b.upTo} disabled={i === draft.brackets.length - 1}
                  onChange={e => setDraft({ ...draft, brackets: draft.brackets.map((x, j) => (j === i ? { ...x, upTo: e.target.value } : x)) })} />
              </Field>
              <Field label="שיעור %">
                <input className="input" inputMode="decimal" value={b.rate} onChange={e => setDraft({ ...draft, brackets: draft.brackets.map((x, j) => (j === i ? { ...x, rate: e.target.value } : x)) })} />
              </Field>
            </div>
          ))}
        </div>
        <h3>שכר מינימום</h3>
        <div className="payslip-rows">
          {draft.minimumWage.map((w, i) => (
            <div key={i} className="payslip-row">
              <Field label="מחודש"><input className="input" inputMode="numeric" value={w.fromMonth} onChange={e => setDraft({ ...draft, minimumWage: draft.minimumWage.map((x, j) => (j === i ? { ...x, fromMonth: e.target.value } : x)) })} /></Field>
              <Field label="לחודש (₪)"><input className="input" inputMode="decimal" value={w.monthly} onChange={e => setDraft({ ...draft, minimumWage: draft.minimumWage.map((x, j) => (j === i ? { ...x, monthly: e.target.value } : x)) })} /></Field>
              <Field label="לשעה (₪)"><input className="input" inputMode="decimal" value={w.hourly} onChange={e => setDraft({ ...draft, minimumWage: draft.minimumWage.map((x, j) => (j === i ? { ...x, hourly: e.target.value } : x)) })} /></Field>
              {draft.minimumWage.length > 1 && <button type="button" className="btn btn-sm secondary" aria-label="הסרה" onClick={() => setDraft({ ...draft, minimumWage: draft.minimumWage.filter((_, j) => j !== i) })}><TrashIcon size={16} /></button>}
            </div>
          ))}
          <button type="button" className="btn btn-sm secondary btn-icon-leading" onClick={() => setDraft({ ...draft, minimumWage: [...draft.minimumWage, { fromMonth: "", monthly: "", hourly: "" }] })}><PlusIcon size={16} /><span>עדכון שכר מינימום באמצע השנה</span></button>
        </div>
        <h3>ביטוח לאומי, ימי תקן וצבירות</h3>
        <div className="payslip-form-grid">
          {RATE_FIELDS.map(([key, label]) => (
            <Field key={key} label={label}><input className="input" inputMode="decimal" value={draft.values[key]} onChange={e => setDraft({ ...draft, values: { ...draft.values, [key]: e.target.value } })} /></Field>
          ))}
        </div>
        <ModalActions busy={busy} onClose={onClose} onSave={save} />
      </div>
    </Modal>
  );
}

function WorkerModal({ row, post, busy, onClose }: { row: PayslipMonthRow; post: PostFn; busy: boolean; onClose: () => void }) {
  const s = row.settings;
  const [d, setD] = useState({
    ...s, startDate: s.startDate ?? "", monthlySalary: s.monthlySalary === null ? "" : String(s.monthlySalary), fixedTaxPct: s.fixedTaxPct === null ? "" : String(s.fixedTaxPct),
    creditPoints: String(s.creditPoints), pensionEmployeePct: String(s.pensionEmployeePct), pensionEmployerPct: String(s.pensionEmployerPct), severancePct: String(s.severancePct),
  });
  const set = (patch: Partial<typeof d>) => setD({ ...d, ...patch });
  async function save() {
    if (await post({ action: "worker", userId: row.userId, settings: d }, "פרטי השכר נשמרו")) onClose();
  }
  return (
    <Modal title={`פרטי שכר · ${row.name}`} onClose={onClose} wide>
      <div className="stack">
        {!row.nationalId && <p className="alert alert-warn">חסר מספר ת.ז. — אפשר להוסיף אותו בכרטיס העובד/ת בעמוד העובדים.</p>}
        <div className="payslip-form-grid">
          <Field label="מס' עובד" hint="ריק = מזהה המערכת"><input className="input" value={d.employeeNumber} maxLength={20} onChange={e => set({ employeeNumber: e.target.value })} /></Field>
          <Field label="תחילת עבודה"><input className="input" type="date" value={d.startDate} onChange={e => set({ startDate: e.target.value })} /></Field>
          <Field label="כתובת"><input className="input" value={d.address} maxLength={200} onChange={e => set({ address: e.target.value })} /></Field>
          <Field label="מצב משפחתי">
            <select className="input" value={d.maritalStatus} onChange={e => set({ maritalStatus: e.target.value as MaritalStatus })}>
              {(Object.keys(MARITAL_NAME) as MaritalStatus[]).map(k => <option key={k} value={k}>{MARITAL_NAME[k]}</option>)}
            </select>
          </Field>
          <Field label="נקודות זיכוי" hint="לפי טופס 101 — תושב/ת 2.25, אישה 2.75"><input className="input" inputMode="decimal" value={d.creditPoints} onChange={e => set({ creditPoints: e.target.value })} /></Field>
          <Field label="אופן תשלום">
            <select className="input" value={d.payType} onChange={e => set({ payType: e.target.value as WorkerPayroll["payType"] })}>
              <option value="PIECE">שעות + בונוס לפי כמות</option>
              <option value="MONTHLY">שכר חודשי קבוע</option>
            </select>
          </Field>
          {d.payType === "MONTHLY" && <Field label="שכר חודשי (₪)"><input className="input" inputMode="decimal" value={d.monthlySalary} onChange={e => set({ monthlySalary: e.target.value })} /></Field>}
          <Field label="מס הכנסה">
            <select className="input" value={d.taxMode} onChange={e => set({ taxMode: e.target.value as WorkerPayroll["taxMode"] })}>
              <option value="BRACKETS">לפי מדרגות ונקודות זיכוי</option>
              <option value="FIXED">שיעור קבוע (למשל משרה נוספת)</option>
              <option value="EXEMPT">פטור (לפי אישור)</option>
            </select>
          </Field>
          {d.taxMode === "FIXED" && <Field label="שיעור מס קבוע %"><input className="input" inputMode="decimal" value={d.fixedTaxPct} onChange={e => set({ fixedTaxPct: e.target.value })} /></Field>}
        </div>
        <label className="checkbox-row">
          <input type="checkbox" checked={d.pensionEnabled} onChange={e => set({ pensionEnabled: e.target.checked })} />
          <span>הפרשה לפנסיה (אחרי תקופת ההמתנה)</span>
        </label>
        {d.pensionEnabled && (
          <div className="payslip-form-grid">
            <Field label="קרן פנסיה"><input className="input" value={d.pensionFund} maxLength={60} onChange={e => set({ pensionFund: e.target.value })} /></Field>
            <Field label="עובד %"><input className="input" inputMode="decimal" value={d.pensionEmployeePct} onChange={e => set({ pensionEmployeePct: e.target.value })} /></Field>
            <Field label="מעסיק %"><input className="input" inputMode="decimal" value={d.pensionEmployerPct} onChange={e => set({ pensionEmployerPct: e.target.value })} /></Field>
            <Field label="פיצויים %"><input className="input" inputMode="decimal" value={d.severancePct} onChange={e => set({ severancePct: e.target.value })} /></Field>
          </div>
        )}
        {row.issued && <p className="muted">השינוי ישפיע על תלושים שעוד לא הונפקו; התלוש של החודש הזה כבר הונפק.</p>}
        <ModalActions busy={busy} onClose={onClose} onSave={save} />
      </div>
    </Modal>
  );
}

function InputsModal({ row, period, post, busy, onClose }: { row: PayslipMonthRow; period: string; post: PostFn; busy: boolean; onClose: () => void }) {
  const i: PayslipInputs = row.inputs;
  const [adjustments, setAdjustments] = useState<Array<{ kind: Adjustment["kind"]; label: string; amount: string }>>(i.adjustments.map(a => ({ ...a, amount: String(a.amount) })));
  const [housing, setHousing] = useState(i.housingDeduction === null ? "" : String(i.housingDeduction));
  const [vacationUsed, setVacationUsed] = useState(String(i.vacationUsed));
  const [sickUsed, setSickUsed] = useState(String(i.sickUsed));
  const [notes, setNotes] = useState(i.notes);
  async function save() {
    const inputs = { adjustments: adjustments.map(a => ({ ...a, amount: Number(a.amount) })), housingDeduction: housing.trim() === "" ? null : housing, vacationUsed, sickUsed, notes };
    if (await post({ action: "inputs", userId: row.userId, period, inputs }, "נשמר")) onClose();
  }
  const update = (index: number, patch: Partial<(typeof adjustments)[number]>) => setAdjustments(adjustments.map((a, j) => (j === index ? { ...a, ...patch } : a)));
  return (
    <Modal title={`ניכויים ותוספות · ${row.name}`} onClose={onClose} wide>
      <div className="stack">
        <Field label="ניכוי מגורים (₪)" hint={`ריק = לפי הלילות בכפר החודש: ${formatMoney(row.housingAuto)}. 0 = ללא ניכוי.`}>
          <input className="input" inputMode="decimal" value={housing} placeholder={String(row.housingAuto)} onChange={e => setHousing(e.target.value)} />
        </Field>
        <h3>שורות נוספות</h3>
        <p className="muted">תשלום נוסף נכנס לברוטו (חייב במס ובביטוח לאומי). ניכוי רשות יורד מהנטו; סכום שלילי הוא החזר — למשל ״החזר נסיעות״ ‎-160.</p>
        <div className="payslip-rows">
          {adjustments.map((a, index) => (
            <div key={index} className="payslip-row">
              <Field label="סוג">
                <select className="input" value={a.kind} onChange={e => update(index, { kind: e.target.value as Adjustment["kind"] })}>
                  <option value="DEDUCTION">ניכוי רשות</option>
                  <option value="EARNING">תשלום נוסף</option>
                </select>
              </Field>
              <Field label="תיאור"><input className="input" value={a.label} maxLength={60} onChange={e => update(index, { label: e.target.value })} /></Field>
              <Field label="סכום (₪)"><input className="input" inputMode="decimal" value={a.amount} onChange={e => update(index, { amount: e.target.value })} /></Field>
              <button type="button" className="btn btn-sm secondary" aria-label="הסרת השורה" onClick={() => setAdjustments(adjustments.filter((_, j) => j !== index))}><TrashIcon size={16} /></button>
            </div>
          ))}
          <button type="button" className="btn btn-sm secondary btn-icon-leading" onClick={() => setAdjustments([...adjustments, { kind: "DEDUCTION", label: "", amount: "" }])}><PlusIcon size={16} /><span>הוספת שורה</span></button>
        </div>
        <div className="payslip-form-grid">
          <Field label="ימי חופש שנוצלו החודש"><input className="input" inputMode="decimal" value={vacationUsed} onChange={e => setVacationUsed(e.target.value)} /></Field>
          <Field label="ימי מחלה שנוצלו החודש"><input className="input" inputMode="decimal" value={sickUsed} onChange={e => setSickUsed(e.target.value)} /></Field>
        </div>
        <Field label="הערות לתלוש"><input className="input" value={notes} maxLength={300} onChange={e => setNotes(e.target.value)} /></Field>
        <ModalActions busy={busy} onClose={onClose} onSave={save} />
      </div>
    </Modal>
  );
}
