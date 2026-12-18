import { z } from "zod";
import type { AppDb } from "@/lib/db";
import { monthRange } from "@/lib/dates";
import { hoursBetween } from "@/lib/hours";
import { getHousingReport } from "@/lib/housing-report";
import {
  adjustmentSchema, calculatePayslip, DEFAULT_WORKER_PAYROLL, EMPTY_YTD, ratesForYear, ratesSchema, seniority,
  type Adjustment, type Balances, type MaritalStatus, type PayrollRates, type PayslipCalc, type WorkerPayroll, type WorkSummary, type YearToDate,
} from "@/lib/payslip";

export type Employer = {
  name: string; address: string; deductionsFile: string; nationalInsuranceFile: string; taxFile: string; corporateNumber: string; preparedBy: string;
};

export type PayslipEmployee = {
  userId: number; name: string; nationalId: string; employeeNumber: string; address: string; startDate: string | null;
  seniority: { years: number; months: number; days: number } | null; maritalStatus: MaritalStatus; creditPoints: number;
  bank: { name: string; branch: string; account: string };
};

/** כל מה שצריך כדי להציג/להדפיס תלוש. בתלוש שהונפק — תמונת המצב שנשמרה בהנפקה. */
export type PayslipDocument = { calc: PayslipCalc; employer: Employer; employee: PayslipEmployee; notes: string; issuedAt: string | null };

export type PayslipInputs = { adjustments: Adjustment[]; housingDeduction: number | null; vacationUsed: number; sickUsed: number; notes: string };
const EMPTY_INPUTS: PayslipInputs = { adjustments: [], housingDeduction: null, vacationUsed: 0, sickUsed: 0, notes: "" };

export type PayslipMonthRow = {
  userId: number;
  name: string;
  nationalId: string;
  hasSettings: boolean;
  missing: string[];
  housingAuto: number;
  inputs: PayslipInputs;
  settings: WorkerPayroll;
  draft: PayslipCalc;
  issued: { issuedAt: string; gross: number; netToPay: number } | null;
};

export const periodSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "חודש אינו תקין");

const text = (max: number) => z.string().trim().max(max).default("");
export const employerSchema = z.object({
  name: text(100), address: text(200), deductionsFile: text(30), nationalInsuranceFile: text(30), taxFile: text(30), corporateNumber: text(30), preparedBy: text(100),
});

const optionalNumber = z.union([z.literal(""), z.null(), z.coerce.number().finite()]).transform(v => (v === "" || v === null ? null : v));
export const workerPayrollSchema = z.object({
  employeeNumber: text(20),
  address: text(200),
  startDate: z.union([z.literal(""), z.null(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "תאריך תחילת עבודה אינו תקין")]).transform(v => v || null),
  maritalStatus: z.enum(["SINGLE", "MARRIED", "DIVORCED", "WIDOWED"]),
  creditPoints: z.coerce.number().min(0, "נקודות זיכוי אינן יכולות להיות שליליות").max(20),
  payType: z.enum(["PIECE", "MONTHLY"]),
  monthlySalary: optionalNumber.refine(v => v === null || v >= 0, "שכר חודשי אינו תקין"),
  taxMode: z.enum(["BRACKETS", "FIXED", "EXEMPT"]),
  fixedTaxPct: optionalNumber.refine(v => v === null || (v >= 0 && v <= 50), "אחוז מס קבוע בין 0 ל-50"),
  pensionEnabled: z.coerce.boolean(),
  pensionEmployeePct: z.coerce.number().min(0).max(20),
  pensionEmployerPct: z.coerce.number().min(0).max(20),
  severancePct: z.coerce.number().min(0).max(20),
  pensionFund: text(60),
}).superRefine((v, ctx) => {
  if (v.payType === "MONTHLY" && !v.monthlySalary) ctx.addIssue({ code: "custom", message: "חסר שכר חודשי", path: ["monthlySalary"] });
  if (v.taxMode === "FIXED" && v.fixedTaxPct === null) ctx.addIssue({ code: "custom", message: "חסר אחוז מס קבוע", path: ["fixedTaxPct"] });
});

export const payslipInputsSchema = z.object({
  adjustments: z.array(adjustmentSchema).max(20),
  housingDeduction: optionalNumber.refine(v => v === null || v >= 0, "ניכוי מגורים אינו יכול להיות שלילי"),
  vacationUsed: z.coerce.number().min(0).max(60),
  sickUsed: z.coerce.number().min(0).max(60),
  notes: text(300),
});

type WorkerRow = {
  id: number; name: string; national_id: string | null; bank_name: string; bank_branch_number: string; bank_account_number: string;
  employee_number: string | null; address: string | null; start_date: string | null; marital_status: MaritalStatus | null; credit_points: number | null;
  pay_type: "PIECE" | "MONTHLY" | null; monthly_salary: number | null; tax_mode: "BRACKETS" | "FIXED" | "EXEMPT" | null; fixed_tax_pct: number | null;
  pension_enabled: number | null; pension_employee_pct: number | null; pension_employer_pct: number | null; severance_pct: number | null; pension_fund: string | null;
  has_settings: number;
};

const WORKER_SELECT = `SELECT u.id,u.name,u.national_id,u.bank_name,u.bank_branch_number,u.bank_account_number,
  w.employee_number,w.address,w.start_date,w.marital_status,w.credit_points,w.pay_type,w.monthly_salary,w.tax_mode,w.fixed_tax_pct,
  w.pension_enabled,w.pension_employee_pct,w.pension_employer_pct,w.severance_pct,w.pension_fund,(w.user_id IS NOT NULL) has_settings
  FROM users u LEFT JOIN worker_payroll w ON w.user_id=u.id`;

function settingsFrom(row: WorkerRow): WorkerPayroll {
  if (!row.has_settings) return { ...DEFAULT_WORKER_PAYROLL };
  return {
    employeeNumber: row.employee_number ?? "", address: row.address ?? "", startDate: row.start_date, maritalStatus: row.marital_status ?? "SINGLE",
    creditPoints: row.credit_points ?? 2.25, payType: row.pay_type ?? "PIECE", monthlySalary: row.monthly_salary, taxMode: row.tax_mode ?? "BRACKETS",
    fixedTaxPct: row.fixed_tax_pct, pensionEnabled: row.pension_enabled === 1, pensionEmployeePct: row.pension_employee_pct ?? 6,
    pensionEmployerPct: row.pension_employer_pct ?? 6.5, severancePct: row.severance_pct ?? 6, pensionFund: row.pension_fund ?? "",
  };
}

function employeeFrom(row: WorkerRow, settings: WorkerPayroll, period: string): PayslipEmployee {
  return {
    userId: row.id, name: row.name, nationalId: row.national_id ?? "", employeeNumber: settings.employeeNumber || String(row.id), address: settings.address,
    startDate: settings.startDate, seniority: seniority(settings.startDate, period), maritalStatus: settings.maritalStatus, creditPoints: settings.creditPoints,
    bank: { name: row.bank_name, branch: row.bank_branch_number, account: row.bank_account_number },
  };
}

function missingDetails(row: WorkerRow, settings: WorkerPayroll): string[] {
  const missing: string[] = [];
  if (!row.national_id) missing.push("ת.ז.");
  if (!settings.startDate) missing.push("תחילת עבודה");
  if (!settings.address) missing.push("כתובת");
  return missing;
}

export class PayslipService {
  constructor(private db: AppDb) {}

  employer(): Employer {
    const row = this.db.prepare("SELECT name,address,deductions_file,national_insurance_file,tax_file,corporate_number,prepared_by FROM payroll_employer WHERE id=1").get() as
      { name: string; address: string; deductions_file: string; national_insurance_file: string; tax_file: string; corporate_number: string; prepared_by: string } | undefined;
    return {
      name: row?.name ?? "", address: row?.address ?? "", deductionsFile: row?.deductions_file ?? "", nationalInsuranceFile: row?.national_insurance_file ?? "",
      taxFile: row?.tax_file ?? "", corporateNumber: row?.corporate_number ?? "", preparedBy: row?.prepared_by ?? "",
    };
  }

  saveEmployer(actorId: number, input: unknown): void {
    const e = employerSchema.parse(input);
    this.db.transaction(() => {
      this.db.prepare(`INSERT INTO payroll_employer(id,name,address,deductions_file,national_insurance_file,tax_file,corporate_number,prepared_by,updated_at)
        VALUES(1,?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET name=excluded.name,address=excluded.address,deductions_file=excluded.deductions_file,
        national_insurance_file=excluded.national_insurance_file,tax_file=excluded.tax_file,corporate_number=excluded.corporate_number,prepared_by=excluded.prepared_by,updated_at=excluded.updated_at`)
        .run(e.name, e.address, e.deductionsFile, e.nationalInsuranceFile, e.taxFile, e.corporateNumber, e.preparedBy);
      this.audit(actorId, "UPDATE", "PAYROLL_EMPLOYER", 1, {});
    })();
  }

  rates(year: number): { rates: PayrollRates; isDefault: boolean } {
    const row = this.db.prepare("SELECT data FROM payroll_rates WHERE year=?").get(year) as { data: string } | undefined;
    let saved: PayrollRates | undefined;
    if (row) { const parsed = ratesSchema.safeParse(JSON.parse(row.data)); if (parsed.success) saved = parsed.data; }
    return ratesForYear(year, saved);
  }

  saveRates(actorId: number, input: unknown): void {
    const rates = ratesSchema.parse(input);
    rates.minimumWage.sort((a, b) => a.fromMonth - b.fromMonth);
    this.db.transaction(() => {
      this.db.prepare(`INSERT INTO payroll_rates(year,data,updated_by,updated_at) VALUES(?,?,?,CURRENT_TIMESTAMP)
        ON CONFLICT(year) DO UPDATE SET data=excluded.data,updated_by=excluded.updated_by,updated_at=excluded.updated_at`).run(rates.year, JSON.stringify(rates), actorId);
      this.audit(actorId, "UPDATE", "PAYROLL_RATES", rates.year, {});
    })();
  }

  saveWorker(actorId: number, userId: number, input: unknown): void {
    const s = workerPayrollSchema.parse(input);
    if (!this.db.prepare("SELECT 1 FROM users WHERE id=? AND role='PICKER'").get(userId)) throw new Error("העובד/ת לא נמצא/ה");
    this.db.transaction(() => {
      this.db.prepare(`INSERT INTO worker_payroll(user_id,employee_number,address,start_date,marital_status,credit_points,pay_type,monthly_salary,tax_mode,fixed_tax_pct,
          pension_enabled,pension_employee_pct,pension_employer_pct,severance_pct,pension_fund,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)
        ON CONFLICT(user_id) DO UPDATE SET employee_number=excluded.employee_number,address=excluded.address,start_date=excluded.start_date,marital_status=excluded.marital_status,
          credit_points=excluded.credit_points,pay_type=excluded.pay_type,monthly_salary=excluded.monthly_salary,tax_mode=excluded.tax_mode,fixed_tax_pct=excluded.fixed_tax_pct,
          pension_enabled=excluded.pension_enabled,pension_employee_pct=excluded.pension_employee_pct,pension_employer_pct=excluded.pension_employer_pct,
          severance_pct=excluded.severance_pct,pension_fund=excluded.pension_fund,updated_at=excluded.updated_at`)
        .run(userId, s.employeeNumber, s.address, s.startDate, s.maritalStatus, s.creditPoints, s.payType, s.payType === "MONTHLY" ? s.monthlySalary : null,
          s.taxMode, s.taxMode === "FIXED" ? s.fixedTaxPct : null, s.pensionEnabled ? 1 : 0, s.pensionEmployeePct, s.pensionEmployerPct, s.severancePct, s.pensionFund);
      this.audit(actorId, "UPDATE", "WORKER_PAYROLL", userId, {});
    })();
  }

  inputs(userId: number, period: string): PayslipInputs {
    const row = this.db.prepare("SELECT adjustments,housing_deduction,vacation_used,sick_used,notes FROM payslip_inputs WHERE user_id=? AND period=?").get(userId, period) as
      { adjustments: string; housing_deduction: number | null; vacation_used: number; sick_used: number; notes: string } | undefined;
    if (!row) return { ...EMPTY_INPUTS, adjustments: [] };
    const adjustments = z.array(adjustmentSchema).safeParse(JSON.parse(row.adjustments));
    return { adjustments: adjustments.success ? adjustments.data : [], housingDeduction: row.housing_deduction, vacationUsed: row.vacation_used, sickUsed: row.sick_used, notes: row.notes };
  }

  saveInputs(actorId: number, userId: number, period: string, input: unknown): void {
    periodSchema.parse(period);
    const i = payslipInputsSchema.parse(input);
    if (this.issuedRow(userId, period)) throw new Error("התלוש כבר הונפק. יש לבטל את ההנפקה לפני שינוי");
    this.db.transaction(() => {
      this.db.prepare(`INSERT INTO payslip_inputs(user_id,period,adjustments,housing_deduction,vacation_used,sick_used,notes,updated_at) VALUES(?,?,?,?,?,?,?,CURRENT_TIMESTAMP)
        ON CONFLICT(user_id,period) DO UPDATE SET adjustments=excluded.adjustments,housing_deduction=excluded.housing_deduction,vacation_used=excluded.vacation_used,
        sick_used=excluded.sick_used,notes=excluded.notes,updated_at=excluded.updated_at`)
        .run(userId, period, JSON.stringify(i.adjustments), i.housingDeduction, i.vacationUsed, i.sickUsed, i.notes);
      this.audit(actorId, "UPDATE", "PAYSLIP_INPUTS", userId, { period });
    })();
  }

  /** עבודת החודש לכל עובד/ת שהשתתף/ה במשמרת שהתקיימה: שעות, ימים ושכר קבלנות לפי תעריפי העובד בחלקה. */
  private work(period: string, today: string, userId?: number): Map<number, WorkSummary> {
    const range = monthRange(Number(period.slice(0, 4)), Number(period.slice(5, 7)));
    const userClause = userId ? "AND sp.user_id=?" : "";
    const params: Array<string | number> = [today, range.start, range.end, ...(userId ? [userId] : [])];
    const shifts = this.db.prepare(
      `SELECT sp.user_id,s.date,COALESCE(sh.start_time,s.start_time) start_time,COALESCE(sh.end_time,s.end_time) end_time
       FROM shift_pickers sp JOIN shifts s ON s.id=sp.shift_id
       LEFT JOIN shift_hours sh ON sh.shift_id=s.id AND sh.user_id=sp.user_id
       WHERE s.status IN ('PUBLISHED','COMPLETED') AND (s.date<? OR s.status='COMPLETED') AND s.date>=? AND s.date<? ${userClause}`
    ).all(...params) as Array<{ user_id: number; date: string; start_time: string; end_time: string }>;
    const pay = this.db.prepare(
      `SELECT q.user_id,COALESCE(SUM(CASE WHEN r.field_id IS NOT NULL THEN unit_amount(q.quantity,r.rate_nis,r.tiers) END),0) amount,
              SUM(CASE WHEN r.field_id IS NULL AND q.quantity>0 THEN 1 ELSE 0 END) unrated
       FROM quantities q JOIN shifts s ON s.id=q.shift_id
       JOIN shift_pickers sp ON sp.shift_id=q.shift_id AND sp.user_id=q.user_id
       LEFT JOIN field_unit_rates r ON r.field_id=s.plantation_field_id AND r.unit=q.unit
       WHERE s.status IN ('PUBLISHED','COMPLETED') AND (s.date<? OR s.status='COMPLETED') AND s.date>=? AND s.date<? ${userClause}
       GROUP BY q.user_id`
    ).all(...params) as Array<{ user_id: number; amount: number; unrated: number | null }>;

    const result = new Map<number, WorkSummary & { dates: Set<string> }>();
    for (const s of shifts) {
      const w = result.get(s.user_id) ?? { hours: 0, days: 0, pieceEarnings: 0, unratedQuantities: 0, dates: new Set<string>() };
      w.hours += hoursBetween(s.start_time, s.end_time);
      w.dates.add(s.date);
      w.days = w.dates.size;
      result.set(s.user_id, w);
    }
    for (const p of pay) {
      const w = result.get(p.user_id);
      if (!w) continue;
      w.pieceEarnings = Math.round(p.amount * 100) / 100;
      w.unratedQuantities = p.unrated ?? 0;
    }
    return new Map([...result].map(([id, w]) => [id, { hours: Math.round(w.hours * 100) / 100, days: w.days, pieceEarnings: w.pieceEarnings, unratedQuantities: w.unratedQuantities }]));
  }

  private issuedRow(userId: number, period: string) {
    return this.db.prepare("SELECT id,data,issued_at,gross,net_to_pay FROM payslips WHERE user_id=? AND period=?").get(userId, period) as
      { id: number; data: string; issued_at: string; gross: number; net_to_pay: number } | undefined;
  }

  /** סכומים מצטברים מתלושים שהונפקו מוקדם יותר באותה שנת מס. */
  private yearToDate(userId: number, period: string): YearToDate {
    const rows = this.db.prepare("SELECT data FROM payslips WHERE user_id=? AND period>=? AND period<? ORDER BY period").all(userId, `${period.slice(0, 4)}-01`, period) as Array<{ data: string }>;
    const ytd = { ...EMPTY_YTD };
    for (const r of rows) {
      const c = (JSON.parse(r.data) as PayslipDocument).calc;
      ytd.months += 1; ytd.gross += c.gross; ytd.taxable += c.taxable; ytd.incomeTax += c.incomeTax;
      ytd.nationalInsurance += c.nationalInsurance; ytd.health += c.health; ytd.personalCredit += c.info.personalCredit;
    }
    return ytd;
  }

  private previousBalances(userId: number, period: string): Balances {
    const row = this.db.prepare("SELECT data FROM payslips WHERE user_id=? AND period<? ORDER BY period DESC LIMIT 1").get(userId, period) as { data: string } | undefined;
    if (!row) return { vacation: 0, sick: 0 };
    const c = (JSON.parse(row.data) as PayslipDocument).calc;
    return { vacation: c.balances.vacation.balance, sick: c.balances.sick.balance };
  }

  private housingCosts(period: string): Map<number, number> {
    const range = monthRange(Number(period.slice(0, 4)), Number(period.slice(5, 7)));
    return new Map(getHousingReport(this.db, range).map(r => [r.user_id, Math.round(r.cost * 100) / 100]));
  }

  private draft(row: WorkerRow, period: string, work: WorkSummary, housingAuto: number, inputs: PayslipInputs): PayslipCalc {
    const settings = settingsFrom(row);
    return calculatePayslip({
      period, rates: this.rates(Number(period.slice(0, 4))).rates, worker: settings, work, adjustments: inputs.adjustments,
      housingDeduction: inputs.housingDeduction ?? housingAuto, previousBalances: this.previousBalances(row.id, period),
      vacationUsed: inputs.vacationUsed, sickUsed: inputs.sickUsed, ytd: this.yearToDate(row.id, period),
    });
  }

  /** עובדים שעבדו בחודש (או שכבר הונפק להם תלוש לחודש), עם טיוטת תלוש לכל אחד. */
  month(period: string, today: string): PayslipMonthRow[] {
    periodSchema.parse(period);
    const work = this.work(period, today);
    const issuedIds = (this.db.prepare("SELECT user_id FROM payslips WHERE period=?").all(period) as Array<{ user_id: number }>).map(r => r.user_id);
    const ids = [...new Set([...work.keys(), ...issuedIds])];
    if (!ids.length) return [];
    const housing = this.housingCosts(period);
    const rows = this.db.prepare(`${WORKER_SELECT} WHERE u.id IN (${ids.map(() => "?").join(",")}) ORDER BY u.name`).all(...ids) as WorkerRow[];
    return rows.map(row => {
      const settings = settingsFrom(row);
      const inputs = this.inputs(row.id, period);
      const housingAuto = housing.get(row.id) ?? 0;
      const w = work.get(row.id) ?? { hours: 0, days: 0, pieceEarnings: 0, unratedQuantities: 0 };
      const issued = this.issuedRow(row.id, period);
      return {
        userId: row.id, name: row.name, nationalId: row.national_id ?? "", hasSettings: row.has_settings === 1, missing: missingDetails(row, settings),
        housingAuto, inputs, settings, draft: this.draft(row, period, w, housingAuto, inputs),
        issued: issued ? { issuedAt: issued.issued_at, gross: issued.gross, netToPay: issued.net_to_pay } : null,
      };
    });
  }

  private workerRow(userId: number): WorkerRow {
    const row = this.db.prepare(`${WORKER_SELECT} WHERE u.id=? AND u.role='PICKER'`).get(userId) as WorkerRow | undefined;
    if (!row) throw new Error("העובד/ת לא נמצא/ה");
    return row;
  }

  /** התלוש לחודש: שהונפק אם קיים, אחרת טיוטה מהנתונים הנוכחיים. */
  document(userId: number, period: string, today: string): PayslipDocument {
    periodSchema.parse(period);
    const issued = this.issuedRow(userId, period);
    if (issued) return JSON.parse(issued.data) as PayslipDocument;
    const row = this.workerRow(userId);
    const settings = settingsFrom(row);
    const inputs = this.inputs(userId, period);
    const work = this.work(period, today, userId).get(userId) ?? { hours: 0, days: 0, pieceEarnings: 0, unratedQuantities: 0 };
    const calc = this.draft(row, period, work, this.housingCosts(period).get(userId) ?? 0, inputs);
    return { calc, employer: this.employer(), employee: employeeFrom(row, settings, period), notes: inputs.notes, issuedAt: null };
  }

  /** מסמכי כל התלושים שהונפקו בחודש, לפי שם העובד/ת. */
  issuedDocuments(period: string): PayslipDocument[] {
    periodSchema.parse(period);
    const rows = this.db.prepare("SELECT p.data FROM payslips p JOIN users u ON u.id=p.user_id WHERE p.period=? ORDER BY u.name").all(period) as Array<{ data: string }>;
    return rows.map(r => JSON.parse(r.data) as PayslipDocument);
  }

  issue(actorId: number, userId: number, period: string, today: string): void {
    periodSchema.parse(period);
    const [year, month] = period.split("-").map(Number) as [number, number];
    if (monthRange(year, month).start > today) throw new Error("אי אפשר להנפיק תלוש לחודש שעוד לא התחיל");
    if (!this.employer().name) throw new Error("יש למלא את פרטי המעסיק לפני הנפקת תלושים");
    this.db.transaction(() => {
      if (this.issuedRow(userId, period)) throw new Error("התלוש כבר הונפק");
      const doc = this.document(userId, period, today);
      const issuedAt = new Date().toISOString();
      const snapshot: PayslipDocument = { ...doc, issuedAt };
      this.db.prepare("INSERT INTO payslips(user_id,period,gross,net_to_pay,data,issued_by,issued_at) VALUES(?,?,?,?,?,?,?)")
        .run(userId, period, doc.calc.gross, doc.calc.netToPay, JSON.stringify(snapshot), actorId, issuedAt);
      this.audit(actorId, "ISSUE", "PAYSLIP", userId, { period, gross: doc.calc.gross, netToPay: doc.calc.netToPay });
    })();
  }

  unissue(actorId: number, userId: number, period: string): void {
    periodSchema.parse(period);
    this.db.transaction(() => {
      const later = this.db.prepare("SELECT period FROM payslips WHERE user_id=? AND period>? ORDER BY period LIMIT 1").get(userId, period) as { period: string } | undefined;
      if (later) throw new Error(`כבר הונפק תלוש מאוחר יותר (${later.period}) שנשען על התלוש הזה. יש לבטל אותו קודם`);
      const result = this.db.prepare("DELETE FROM payslips WHERE user_id=? AND period=?").run(userId, period);
      if (!result.changes) throw new Error("התלוש לא נמצא");
      this.audit(actorId, "UNISSUE", "PAYSLIP", userId, { period });
    })();
  }

  private audit(actorId: number, action: string, entity: string, entityId: number, metadata: Record<string, unknown>): void {
    this.db.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES(?,?,?,?,?)").run(actorId, action, entity, entityId, JSON.stringify(metadata));
  }
}
