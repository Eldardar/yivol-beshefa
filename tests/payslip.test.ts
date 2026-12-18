import { beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type AppDb } from "@/lib/db";
import { PayslipService } from "@/lib/services/payslips";
import { bracketTax, calculatePayslip, DEFAULT_WORKER_PAYROLL, EMPTY_YTD, RATES_2026, ratesSchema, seniority, type PayslipInput } from "@/lib/payslip";

const base: PayslipInput = {
  period: "2026-11",
  rates: RATES_2026,
  worker: DEFAULT_WORKER_PAYROLL,
  work: { hours: 0, days: 0, pieceEarnings: 0, unratedQuantities: 0 },
  adjustments: [],
  housingDeduction: 0,
  previousBalances: { vacation: 0, sick: 0 },
  vacationUsed: 0,
  sickUsed: 0,
  ytd: EMPTY_YTD,
};

// המספרים בבדיקות האלה לקוחים מתלושי נובמבר 2026 שהפיק רואה החשבון.
describe("calculatePayslip", () => {
  it("splits piece-rate pay into a minimum-wage base and a target bonus", () => {
    const slip = calculatePayslip({ ...base, work: { hours: 65.33, days: 10, pieceEarnings: 2312.68 + 730.12, unratedQuantities: 0 }, housingDeduction: 815, previousBalances: { vacation: 1.15, sick: 1.72 } });
    expect(slip.earnings).toEqual([
      { label: "שכר יסוד", quantity: 65.33, rate: 35.4, amount: 2313 },
      { label: "בונוס עמידה ביעדים", quantity: 1, rate: 730.12, amount: 730 },
    ]);
    expect(slip.gross).toBe(3043);
    expect(slip.nationalInsurance).toBe(32);
    expect(slip.health).toBe(98);
    expect(slip.incomeTax).toBe(0);
    expect(slip.net).toBe(2913);
    expect(slip.netToPay).toBe(2098);
    expect(slip.balances.vacationAccrual).toBeCloseTo(0.359, 3);
    expect(slip.balances.sickAccrual).toBeCloseTo(0.538, 3);
    expect(slip.balances.vacation.balance).toBeCloseTo(1.51, 2);
    expect(slip.info.dailyRate).toBe(297.36);
  });

  it("pays at least the hourly minimum when the piece rate earned less", () => {
    const slip = calculatePayslip({ ...base, work: { hours: 6, days: 1, pieceEarnings: 150, unratedQuantities: 0 } });
    expect(slip.earnings).toEqual([{ label: "שכר יסוד", quantity: 6, rate: 35.4, amount: 212 }]);
    expect(slip.nationalInsurance + slip.health).toBe(9);
    expect(slip.net).toBe(203);
  });

  it("treats a negative voluntary deduction as a refund and lets net-to-pay go below zero", () => {
    const refund = calculatePayslip({ ...base, work: { hours: 77.08, days: 10, pieceEarnings: 4553.57, unratedQuantities: 0 }, housingDeduction: 250, adjustments: [{ kind: "DEDUCTION", label: "החזר נסיעות", amount: -160 }] });
    expect(refund.gross).toBe(4554);
    expect(refund.mandatoryTotal).toBe(194);
    expect(refund.voluntaryTotal).toBe(90);
    expect(refund.netToPay).toBe(4270);
    const negative = calculatePayslip({ ...base, work: { hours: 5.5, days: 1, pieceEarnings: 220.0, unratedQuantities: 0 }, housingDeduction: 285 });
    expect(negative.netToPay).toBeLessThan(0);
  });

  it("pays a monthly salary and accrues a full month of leave", () => {
    const slip = calculatePayslip({
      ...base,
      worker: { ...DEFAULT_WORKER_PAYROLL, payType: "MONTHLY", monthlySalary: 7000 },
      work: { hours: 83, days: 13, pieceEarnings: 0, unratedQuantities: 0 },
      ytd: { ...EMPTY_YTD, months: 5, gross: 20399, taxable: 20399, personalCredit: 2722.5 },
    });
    expect(slip.gross).toBe(7000);
    expect(slip.nationalInsurance).toBe(73);
    expect(slip.health).toBe(226);
    expect(slip.incomeTax).toBe(0);
    expect(slip.net).toBe(6701);
    expect(slip.balances.vacationAccrual).toBe(1);
    expect(slip.balances.sickAccrual).toBe(1.5);
  });

  it("withholds income tax cumulatively over the tax year", () => {
    const worker = { ...DEFAULT_WORKER_PAYROLL, payType: "MONTHLY" as const, monthlySalary: 12000 };
    const first = calculatePayslip({ ...base, period: "2026-01", worker });
    // 7,010×10% + 3,050×14% + 1,940×20% − 2.25×242
    expect(first.incomeTax).toBe(Math.round(701 + 427 + 388 - 544.5));
    const second = calculatePayslip({ ...base, period: "2026-02", worker, ytd: first.ytd });
    // המצטבר מתקן את העיגול של החודש הקודם
    expect(first.incomeTax + second.incomeTax).toBe(Math.round(2 * (701 + 427 + 388 - 544.5)));
    expect(second.ytd.months).toBe(2);
    const exempt = calculatePayslip({ ...base, period: "2026-01", worker: { ...worker, taxMode: "EXEMPT" } });
    expect(exempt.incomeTax).toBe(0);
    const fixed = calculatePayslip({ ...base, period: "2026-01", worker: { ...worker, taxMode: "FIXED", fixedTaxPct: 47 } });
    expect(fixed.incomeTax).toBe(5640);
  });

  it("switches Bituach Leumi to the full rate above the reduced threshold", () => {
    const slip = calculatePayslip({ ...base, worker: { ...DEFAULT_WORKER_PAYROLL, payType: "MONTHLY", monthlySalary: 10000 } });
    expect(slip.nationalInsurance).toBe(Math.round(7703 * 0.0104 + 2297 * 0.07));
    expect(slip.health).toBe(Math.round(7703 * 0.0323 + 2297 * 0.0517));
  });

  it("deducts the employee pension and adds the employer share to the cost", () => {
    const slip = calculatePayslip({ ...base, worker: { ...DEFAULT_WORKER_PAYROLL, payType: "MONTHLY", monthlySalary: 6000, pensionEnabled: true } });
    expect(slip.pensionEmployee).toBe(360);
    expect(slip.employer.pension).toBe(390);
    expect(slip.employer.severance).toBe(360);
  });

  it("uses the minimum wage that applied in the slip's month", () => {
    const march = calculatePayslip({ ...base, period: "2026-03", work: { hours: 10, days: 1, pieceEarnings: 0, unratedQuantities: 0 } });
    expect(march.earnings[0]!.rate).toBe(34.32);
  });
});

describe("helpers", () => {
  it("computes bracket tax with scaled ceilings", () => {
    expect(bracketTax(7010, RATES_2026.taxBrackets)).toBeCloseTo(701);
    expect(bracketTax(14020, RATES_2026.taxBrackets, 2)).toBeCloseTo(1402);
  });

  it("counts seniority to the end of the month", () => {
    expect(seniority("2026-08-03", "2026-11")).toEqual({ years: 0, months: 3, days: 28 });
    expect(seniority("2026-11-30", "2026-11")).toEqual({ years: 0, months: 0, days: 1 });
    expect(seniority(null, "2026-11")).toBeNull();
  });

  it("accepts the default rates and rejects brackets that do not rise", () => {
    expect(ratesSchema.safeParse(RATES_2026).success).toBe(true);
    const bad = { ...RATES_2026, taxBrackets: [{ upTo: 9000, rate: 10 }, { upTo: 8000, rate: 14 }, { upTo: null, rate: 50 }] };
    expect(ratesSchema.safeParse(bad).success).toBe(false);
  });
});


describe("PayslipService", () => {
  let db: AppDb;
  let admin: number;
  let field: number;
  let picker: number;
  const service = () => new PayslipService(db);

  function shift(date: string, start: string, end: string, quantity: number, status = "COMPLETED") {
    const id = Number(db.prepare("INSERT INTO shifts(date,start_time,end_time,plantation_field_id,leader_id,notes,created_by,status) VALUES(?,?,?,?,?,?,?,?)").run(date, start, end, field, admin, "", admin, status).lastInsertRowid);
    db.prepare("INSERT INTO shift_pickers(shift_id,user_id) VALUES(?,?)").run(id, picker);
    db.prepare("INSERT INTO quantities(shift_id,user_id,quantity,unit,updated_by) VALUES(?,?,?,?,?)").run(id, picker, quantity, "DOLAV", admin);
    return id;
  }

  beforeEach(() => {
    db = createTestDb();
    admin = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("מנהל", "admin@example.com", "0500000000", "ADMIN", "x").lastInsertRowid);
    picker = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash,national_id) VALUES(?,?,?,?,?,?)").run("דנה לוי", "dana@example.com", "0500000001", "PICKER", "x", "000000018").lastInsertRowid);
    const farm = Number(db.prepare("INSERT INTO farms(name,contact_person,phone,address) VALUES(?,?,?,?)").run("משק", "איש", "0500000003", "כתובת").lastInsertRowid);
    field = Number(db.prepare("INSERT INTO plantation_fields(farm_id,fruit_type,fruit_subtype,name) VALUES(?,?,?,?)").run(farm, "תות", "", "חלקה").lastInsertRowid);
    db.prepare("INSERT INTO field_unit_rates(field_id,unit,rate_nis) VALUES(?,?,?)").run(field, "DOLAV", 100);
  });

  it("drafts a slip from the month's shifts: hours, days and piece pay", () => {
    shift("2026-11-02", "06:00", "12:00", 5);
    shift("2026-11-03", "06:00", "13:30", 1);
    shift("2026-12-01", "06:00", "12:00", 9);
    const [row] = service().month("2026-11", "2026-12-18");
    expect(row!.name).toBe("דנה לוי");
    expect(row!.draft.info.hours).toBe(13.5);
    expect(row!.draft.info.days).toBe(2);
    // 13.5 שעות × 35.40 = 477.90; שכר קבלנות 600 → בונוס 122.10
    expect(row!.draft.earnings.map(l => l.amount)).toEqual([478, 122]);
    expect(row!.missing).toEqual(["תחילת עבודה", "כתובת"]);
  });

  it("issues a frozen snapshot that later shift changes do not touch, and carries balances forward", () => {
    shift("2026-10-05", "06:00", "12:00", 5);
    service().saveEmployer(admin, { name: "יבול בשפע", deductionsFile: "912345678" });
    service().issue(admin, picker, "2026-10", "2026-12-18");
    shift("2026-10-06", "06:00", "12:00", 50);
    const issued = service().document(picker, "2026-10", "2026-12-18");
    expect(issued.issuedAt).not.toBeNull();
    expect(issued.calc.gross).toBe(500);
    expect(() => service().issue(admin, picker, "2026-10", "2026-12-18")).toThrow("כבר הונפק");

    shift("2026-11-05", "06:00", "12:00", 5);
    const november = service().document(picker, "2026-11", "2026-12-18");
    expect(november.calc.balances.vacation.previous).toBe(issued.calc.balances.vacation.balance);
    expect(november.calc.ytd.months).toBe(2);
    service().issue(admin, picker, "2026-11", "2026-12-18");
    expect(() => service().unissue(admin, picker, "2026-10")).toThrow("מאוחר יותר");
    service().unissue(admin, picker, "2026-11");
    expect(service().document(picker, "2026-11", "2026-12-18").issuedAt).toBeNull();
  });

  it("refuses to issue before the employer details are filled in", () => {
    shift("2026-11-02", "06:00", "12:00", 5);
    expect(() => service().issue(admin, picker, "2026-11", "2026-12-18")).toThrow("פרטי המעסיק");
  });

  it("deducts housing from the village nights unless the admin overrides it", () => {
    shift("2026-11-02", "06:00", "12:00", 5);
    const village = Number(db.prepare("INSERT INTO villages(name) VALUES(?)").run("כפר").lastInsertRowid);
    const option = Number(db.prepare("INSERT INTO village_sleeping_options(village_id,name,cost_per_day) VALUES(?,?,?)").run(village, "אוהל", 40).lastInsertRowid);
    for (const date of ["2026-11-01", "2026-11-02"]) db.prepare("INSERT INTO housing_status(user_id,date,status,sleeping_option_id) VALUES(?,?,?,?)").run(picker, date, "IN_VILLAGE", option);
    expect(service().month("2026-11", "2026-12-18")[0]!.draft.voluntary).toEqual([{ label: "ניכוי מגורים", quantity: 1, amount: 80 }]);
    service().saveInputs(admin, picker, "2026-11", { adjustments: [{ kind: "DEDUCTION", label: "החזר נסיעות", amount: -50 }], housingDeduction: 0, vacationUsed: 0, sickUsed: 0, notes: "" });
    expect(service().month("2026-11", "2026-12-18")[0]!.draft.voluntary).toEqual([{ label: "החזר נסיעות", quantity: -1, amount: -50 }]);
  });

  it("validates worker settings", () => {
    expect(() => service().saveWorker(admin, picker, { maritalStatus: "SINGLE", creditPoints: 2.25, payType: "MONTHLY", monthlySalary: "", taxMode: "BRACKETS", pensionEnabled: false, pensionEmployeePct: 6, pensionEmployerPct: 6.5, severancePct: 6 })).toThrow();
    service().saveWorker(admin, picker, { address: "הרימון 3, מצפה רמון", startDate: "2026-08-03", maritalStatus: "MARRIED", creditPoints: 2.75, payType: "PIECE", monthlySalary: "", taxMode: "BRACKETS", fixedTaxPct: "", pensionEnabled: false, pensionEmployeePct: 6, pensionEmployerPct: 6.5, severancePct: 6 });
    shift("2026-11-02", "06:00", "12:00", 5);
    const doc = service().document(picker, "2026-11", "2026-12-18");
    expect(doc.employee.creditPoints).toBe(2.75);
    expect(doc.employee.seniority).toEqual({ years: 0, months: 3, days: 28 });
  });
});
