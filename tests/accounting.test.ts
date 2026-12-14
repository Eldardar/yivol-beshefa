import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type Database from "better-sqlite3";
import { createTestDb } from "@/lib/db";
import { IncomeService } from "@/lib/services/income";
import { ExpenseService } from "@/lib/services/expenses";
import { PayrollService } from "@/lib/services/payroll";
import { resolvePeriod } from "@/lib/period";
import { PAYROLL_LINE_LABEL, buildProfitAndLoss, classifyExpense, comparativePeriod, expenseNetAmount, formatAccounting, incomeByFarm, statementRows } from "@/lib/accounting";
import type { ExpenseRow } from "@/lib/expenses";

let db: Database.Database;
let dir: string;
let admin: number;
let field: number;
let farm: number;

function shift(date: string, status: string, goals: Array<[string, number, number | null]>): number {
  const id = Number(db.prepare("INSERT INTO shifts(date,start_time,end_time,plantation_field_id,leader_id,notes,created_by,status) VALUES(?,?,?,?,?,?,?,?)").run(date, "06:00", "12:00", field, admin, "", admin, status).lastInsertRowid);
  for (const [unit, goal, actual] of goals) db.prepare("INSERT INTO shift_goals(shift_id,unit,goal,actual) VALUES(?,?,?,?)").run(id, unit, goal, actual);
  return id;
}

beforeEach(() => {
  db = createTestDb();
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "accounting-"));
  admin = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("מנהל", "admin@example.com", "0500000000", "ADMIN", "x").lastInsertRowid);
  farm = Number(db.prepare("INSERT INTO farms(name,contact_person,phone,address) VALUES(?,?,?,?)").run("משק כהן", "איש", "0500000003", "כתובת").lastInsertRowid);
  field = Number(db.prepare("INSERT INTO plantation_fields(farm_id,fruit_type,fruit_subtype,name) VALUES(?,?,?,?)").run(farm, "תות", "סטרולסה", "חלקה 3").lastInsertRowid);
  db.prepare("INSERT INTO field_company_rates(field_id,unit,rate_nis) VALUES(?,?,?)").run(field, "DOLAV", 120);
});
afterEach(() => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

describe("הכנסות ממשמרות", () => {
  it("מחשב תוצאה סופית × הכנסת החברה ליחידה, רק במשמרות שנסגרו ובתוך התקופה", () => {
    const closed = shift("2026-08-10", "COMPLETED", [["DOLAV", 10, 12.5], ["BUCKET", 5, 4]]);
    shift("2026-08-11", "PUBLISHED", [["DOLAV", 10, 9]]);
    shift("2026-08-12", "COMPLETED", [["DOLAV", 10, null]]);
    shift("2026-09-01", "COMPLETED", [["DOLAV", 1, 1]]);

    const rows = new IncomeService(db).list({ start: "2026-08-01", end: "2026-09-01" });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ shiftId: closed, farmName: "משק כהן", fieldLabel: "חלקה 3 · תות סטרולסה", total: 1500, missingRates: 1 });
    expect(rows[0]!.lines).toEqual([
      { unit: "DOLAV", quantity: 12.5, rate: 120, amount: 1500 },
      { unit: "BUCKET", quantity: 4, rate: null, amount: null },
    ]);
    expect(new IncomeService(db).list()).toHaveLength(2);
    expect(incomeByFarm(new IncomeService(db).list())).toEqual([{ farmId: farm, farmName: "משק כהן", shifts: 2, total: 1620 }]);
  });
});

const expense = (values: Partial<ExpenseRow>) => ({ amount_before_vat: null, total_ils: null, vat: null, expense_type: null, secondary_category: null, business_department: null, tax_classification: null, execution_area: null, business_type: null, details: null, supplier_name: null, ...values }) as ExpenseRow;

describe("הוצאות בדוח רווח והפסד", () => {
  it("לוקח את הסכום לפני מע\"מ, ובהיעדרו את הכולל פחות המע\"מ", () => {
    expect(expenseNetAmount({ amount_before_vat: 100, total_ils: 118, vat: 18 })).toBe(100);
    expect(expenseNetAmount({ amount_before_vat: null, total_ils: 118, vat: 18 })).toBe(100);
    expect(expenseNetAmount({ amount_before_vat: null, total_ils: 50, vat: null })).toBe(50);
    expect(expenseNetAmount({ amount_before_vat: null, total_ils: null, vat: 3 })).toBeNull();
  });

  it("הסעיף שנבחר בהוצאה גובר על הניחוש, וערך לא תקין נדחה בשמירה", () => {
    expect(classifyExpense(expense({ details: "סולר לטנדר", pl_section: "ADMIN" }))).toBe("ADMIN");
    const service = new ExpenseService(db, dir);
    const id = service.create(admin, "MANUAL", { invoice_date: "2026-08-01", pl_section: "SELLING", total_ils: 10 });
    expect(service.list()[0]).toMatchObject({ id, pl_section: "SELLING" });
    service.update(admin, id, { invoice_date: "2026-08-01", pl_section: "", total_ils: 10 });
    expect(service.list()[0]!.pl_section).toBeNull();
    expect(() => service.create(admin, "MANUAL", { pl_section: "OTHER" })).toThrow();

    const pl = buildProfitAndLoss([], [expense({ pl_section: "FINANCE", amount_before_vat: 5 }), expense({ details: "סולר", amount_before_vat: 7 })]);
    expect(pl).toMatchObject({ expensesGuessed: 1 });
    expect(pl.finance.total).toBe(5);
    expect(pl.costOfRevenue.total).toBe(7);
  });

  it("מסווג לסעיפים לפי מילות מפתח, וברירת המחדל היא הנהלה וכלליות", () => {
    expect(classifyExpense(expense({ supplier_name: "בנק הפועלים", details: "עמלת העברה" }))).toBe("FINANCE");
    expect(classifyExpense(expense({ expense_type: "פרסום בפייסבוק" }))).toBe("SELLING");
    expect(classifyExpense(expense({ details: "סולר לטנדר" }))).toBe("COST_OF_REVENUE");
    expect(classifyExpense(expense({ details: "רואה חשבון" }))).toBe("ADMIN");
  });
});

describe("דוח רווח והפסד", () => {
  it("מחשב רווח גולמי, תפעולי ולפני מס מהכנסות המשמרות וההוצאות", () => {
    shift("2026-08-10", "COMPLETED", [["DOLAV", 10, 10]]);
    const expenses = new ExpenseService(db, dir);
    expenses.create(admin, "MANUAL", { invoice_date: "2026-08-02", expense_type: "דלק", amount_before_vat: 300, total_ils: 354 });
    expenses.create(admin, "MANUAL", { invoice_date: "2026-08-03", expense_type: "פרסום", total_ils: 100 });
    expenses.create(admin, "MANUAL", { invoice_date: "2026-08-04", expense_type: "הנהלת חשבונות", amount_before_vat: 200 });
    expenses.create(admin, "MANUAL", { invoice_date: "2026-08-05", details: "עמלות בנק", total_ils: 20 });
    expenses.create(admin, "MANUAL", { invoice_date: "2026-08-06", supplier_name: "ללא סכום" });

    const range = { start: "2026-08-01", end: "2026-09-01" };
    const pl = buildProfitAndLoss(new IncomeService(db).list(range), expenses.list(range));
    expect(pl).toMatchObject({ revenue: 1200, grossProfit: 900, operatingProfit: 600, profitBeforeTax: 580, expenseCount: 4, expensesWithoutAmount: 1 });
    expect(pl.costOfRevenue.lines).toEqual([{ label: "דלק", amount: 300 }]);
    expect(pl.finance.lines).toEqual([{ label: "שונות", amount: 20 }]);

    const rows = statementRows(pl, null);
    expect(rows[0]).toMatchObject({ label: "הכנסות ממתן שירותים", current: 1200, prior: null });
    expect(rows.at(-1)).toMatchObject({ kind: "total", current: 580 });
  });

  it("משווה לתקופה המקבילה אשתקד, ומציג פירוט שהופיע רק באחת התקופות", () => {
    expect(comparativePeriod(resolvePeriod({ view: "year", y: "2026" }, "2026-12-14"))).toEqual({ range: { start: "2025-01-01", end: "2026-01-01" }, label: "2025" });
    expect(comparativePeriod(resolvePeriod({ view: "month", y: "2026", m: "3" }, "2026-12-14"))).toEqual({ range: { start: "2025-03-01", end: "2025-04-01" }, label: "מרץ 2025" });
    expect(comparativePeriod(resolvePeriod({ view: "custom", from: "2024-02-29", to: "2024-03-10" }, "2026-12-14"))?.range).toEqual({ start: "2023-02-28", end: "2023-03-11" });
    expect(comparativePeriod(resolvePeriod({}, "2026-12-14"))).toBeNull();

    const current = buildProfitAndLoss([], [expense({ expense_type: "דלק", amount_before_vat: 10 })]);
    const prior = buildProfitAndLoss([], [expense({ expense_type: "ציוד", amount_before_vat: 5 })]);
    const details = statementRows(current, prior).filter(r => r.kind === "detail");
    expect(details).toEqual([
      { label: "דלק", kind: "detail", current: 10, prior: 0 },
      { label: "ציוד", kind: "detail", current: 0, prior: 5 },
    ]);
  });

  it("מציג סכומים בסגנון חשבונאי", () => {
    expect(formatAccounting(1234.4)).toBe("1,234");
    expect(formatAccounting(-50)).toBe("(50)");
    expect(formatAccounting(0.2)).toBe("-");
    expect(formatAccounting(null)).toBe("");
  });
});

describe("שכר עובדים בדוח רווח והפסד", () => {
  function picker(name: string, phone: string): number {
    return Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run(name, `${phone}@example.com`, phone, "PICKER", "x").lastInsertRowid);
  }
  function report(shiftId: number, userId: number, unit: string, quantity: number) {
    db.prepare("INSERT OR IGNORE INTO shift_pickers(shift_id,user_id) VALUES(?,?)").run(shiftId, userId);
    db.prepare("INSERT INTO quantities(shift_id,user_id,quantity,unit,updated_by) VALUES(?,?,?,?,?)").run(shiftId, userId, quantity, unit, admin);
  }

  it("מחשב כמות × תעריף העובד במשמרות שנסגרו או שעברו, לפי התקופה", () => {
    db.prepare("INSERT INTO field_unit_rates(field_id,unit,rate_nis) VALUES(?,?,?)").run(field, "DOLAV", 40);
    const a = picker("עובד א", "0501111111");
    const b = picker("עובד ב", "0502222222");
    const closed = shift("2026-08-10", "COMPLETED", []);
    report(closed, a, "DOLAV", 3);
    report(closed, b, "DOLAV", 2);
    report(closed, b, "BUCKET", 9);
    report(shift("2026-08-11", "PUBLISHED", []), a, "DOLAV", 1);
    report(shift("2026-08-20", "PUBLISHED", []), a, "DOLAV", 100);
    report(shift("2026-08-12", "CANCELLED", []), a, "DOLAV", 100);
    report(shift("2026-09-01", "COMPLETED", []), a, "DOLAV", 100);

    const summary = new PayrollService(db).summary("2026-08-15", { start: "2026-08-01", end: "2026-09-01" });
    expect(summary).toEqual({ total: 240, workers: 2, shifts: 2, unratedQuantities: 1 });

    const pl = buildProfitAndLoss([], [], summary);
    expect(pl.costOfRevenue.lines[0]).toEqual({ label: PAYROLL_LINE_LABEL, amount: 240 });
    expect(pl.grossProfit).toBe(-240);
  });

  it("הוצאה שסומנה כשכר עובדים אינה נספרת שוב", () => {
    const pl = buildProfitAndLoss([], [expense({ pl_section: "PAYROLL", amount_before_vat: 500 }), expense({ pl_section: "ADMIN", amount_before_vat: 10 })], { total: 300, workers: 1, shifts: 1, unratedQuantities: 0 });
    expect(pl).toMatchObject({ payrollExpensesExcluded: 1, expenseCount: 1, operatingProfit: -310 });
  });
});
