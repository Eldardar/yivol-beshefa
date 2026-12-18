import { z } from "zod";

// חישוב תלוש שכר ישראלי לחודש אחד. פונקציות טהורות: הנתונים מגיעים מ-PayslipService.
// המבנה עוקב אחרי התלושים שהפיק רואה החשבון עד היום: שכר יסוד = שעות × שכר מינימום לשעה,
// והפרש שכר הקבלנות (כמות × תעריף) מעליו מוצג כ"בונוס עמידה ביעדים".

export type TaxBracket = { upTo: number | null; rate: number };
export type MinimumWage = { fromMonth: number; monthly: number; hourly: number };

export type PayrollRates = {
  year: number;
  creditPointMonthly: number;
  taxBrackets: TaxBracket[];
  blReducedThreshold: number;
  blMaxIncome: number;
  employeeBlReducedPct: number;
  employeeBlFullPct: number;
  employeeHealthReducedPct: number;
  employeeHealthFullPct: number;
  employerBlReducedPct: number;
  employerBlFullPct: number;
  minimumWage: MinimumWage[];
  standardDays: number;
  standardHours: number;
  pensionCreditPct: number;
  pensionCreditSalaryCap: number;
  vacationDaysPerYear: number;
  sickDaysPerMonth: number;
};

// שיעורי 2026, כפי שפורסמו (מדרגות המס החודשיות אחרי הריווח, ב"ל מ-1.1.2026, שכר מינימום מ-1.4.2026).
export const RATES_2026: PayrollRates = {
  year: 2026,
  creditPointMonthly: 242,
  taxBrackets: [
    { upTo: 7010, rate: 10 },
    { upTo: 10060, rate: 14 },
    { upTo: 19000, rate: 20 },
    { upTo: 25100, rate: 31 },
    { upTo: 46690, rate: 35 },
    { upTo: 60130, rate: 47 },
    { upTo: null, rate: 50 },
  ],
  blReducedThreshold: 7703,
  blMaxIncome: 51910,
  employeeBlReducedPct: 1.04,
  employeeBlFullPct: 7,
  employeeHealthReducedPct: 3.23,
  employeeHealthFullPct: 5.17,
  employerBlReducedPct: 4.51,
  employerBlFullPct: 7.6,
  minimumWage: [
    { fromMonth: 1, monthly: 6247.67, hourly: 34.32 },
    { fromMonth: 4, monthly: 6443.85, hourly: 35.4 },
  ],
  standardDays: 21.67,
  standardHours: 182,
  pensionCreditPct: 35,
  pensionCreditSalaryCap: 9700,
  vacationDaysPerYear: 12,
  sickDaysPerMonth: 1.5,
};

const money = z.coerce.number().finite().min(0).max(10_000_000);
const pct = z.coerce.number().finite().min(0).max(100);
export const ratesSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  creditPointMonthly: money,
  taxBrackets: z.array(z.object({ upTo: money.nullable(), rate: pct })).min(1).max(12)
    .refine(list => list.at(-1)!.upTo === null, "המדרגה האחרונה צריכה להיות ללא תקרה")
    .refine(list => list.slice(0, -1).every((b, i, all) => b.upTo !== null && (i === 0 || b.upTo > all[i - 1]!.upTo!)), "תקרות המדרגות צריכות לעלות"),
  blReducedThreshold: money,
  blMaxIncome: money,
  employeeBlReducedPct: pct,
  employeeBlFullPct: pct,
  employeeHealthReducedPct: pct,
  employeeHealthFullPct: pct,
  employerBlReducedPct: pct,
  employerBlFullPct: pct,
  minimumWage: z.array(z.object({ fromMonth: z.coerce.number().int().min(1).max(12), monthly: money, hourly: money })).min(1).max(12)
    .refine(list => list[0]!.fromMonth === 1, "שכר המינימום הראשון צריך לחול מינואר"),
  standardDays: z.coerce.number().positive().max(31),
  standardHours: z.coerce.number().positive().max(400),
  pensionCreditPct: pct,
  pensionCreditSalaryCap: money,
  vacationDaysPerYear: z.coerce.number().min(0).max(60),
  sickDaysPerMonth: z.coerce.number().min(0).max(5),
});

/** שיעורי שנה: מה שנשמר, אחרת ברירת המחדל (2026) — עם סימון שיש לבדוק אותם. */
export function ratesForYear(year: number, saved: PayrollRates | undefined): { rates: PayrollRates; isDefault: boolean } {
  if (saved) return { rates: saved, isDefault: false };
  return { rates: { ...RATES_2026, year }, isDefault: year !== RATES_2026.year };
}

export function minimumWageFor(rates: PayrollRates, month: number): MinimumWage {
  return [...rates.minimumWage].sort((a, b) => a.fromMonth - b.fromMonth).filter(w => w.fromMonth <= month).at(-1) ?? rates.minimumWage[0]!;
}

export type MaritalStatus = "SINGLE" | "MARRIED" | "DIVORCED" | "WIDOWED";
export const MARITAL_LABEL: Record<MaritalStatus, string> = { SINGLE: "ר", MARRIED: "נ", DIVORCED: "ג", WIDOWED: "א" };
export const MARITAL_NAME: Record<MaritalStatus, string> = { SINGLE: "רווק/ה", MARRIED: "נשוי/אה", DIVORCED: "גרוש/ה", WIDOWED: "אלמן/ה" };

export type WorkerPayroll = {
  employeeNumber: string;
  address: string;
  startDate: string | null;
  maritalStatus: MaritalStatus;
  creditPoints: number;
  payType: "PIECE" | "MONTHLY";
  monthlySalary: number | null;
  taxMode: "BRACKETS" | "FIXED" | "EXEMPT";
  fixedTaxPct: number | null;
  pensionEnabled: boolean;
  pensionEmployeePct: number;
  pensionEmployerPct: number;
  severancePct: number;
  pensionFund: string;
};

export const DEFAULT_WORKER_PAYROLL: WorkerPayroll = {
  employeeNumber: "", address: "", startDate: null, maritalStatus: "SINGLE", creditPoints: 2.25,
  payType: "PIECE", monthlySalary: null, taxMode: "BRACKETS", fixedTaxPct: null,
  pensionEnabled: false, pensionEmployeePct: 6, pensionEmployerPct: 6.5, severancePct: 6, pensionFund: "",
};

export type Adjustment = { kind: "EARNING" | "DEDUCTION"; label: string; amount: number };
export const adjustmentSchema = z.object({
  kind: z.enum(["EARNING", "DEDUCTION"]),
  label: z.string().trim().min(1, "חסר תיאור").max(60),
  amount: z.coerce.number().finite().min(-1_000_000).max(1_000_000).refine(v => v !== 0, "סכום 0"),
});

export type WorkSummary = {
  hours: number;
  days: number;
  pieceEarnings: number;
  unratedQuantities: number;
};

export type YearToDate = { months: number; gross: number; taxable: number; incomeTax: number; nationalInsurance: number; health: number; personalCredit: number };
export const EMPTY_YTD: YearToDate = { months: 0, gross: 0, taxable: 0, incomeTax: 0, nationalInsurance: 0, health: 0, personalCredit: 0 };

export type Balances = { vacation: number; sick: number };

export type PayslipInput = {
  period: string;
  rates: PayrollRates;
  worker: WorkerPayroll;
  work: WorkSummary;
  adjustments: Adjustment[];
  housingDeduction: number;
  previousBalances: Balances;
  vacationUsed: number;
  sickUsed: number;
  ytd: YearToDate;
};

export type PayslipLine = { label: string; quantity: number; rate: number; amount: number };
export type BalanceRow = { previous: number; accrued: number; used: number; balance: number };

export type PayslipCalc = {
  period: string;
  earnings: PayslipLine[];
  gross: number;
  taxable: number;
  incomeTax: number;
  nationalInsurance: number;
  health: number;
  pensionEmployee: number;
  mandatory: Array<{ label: string; amount: number }>;
  mandatoryTotal: number;
  net: number;
  voluntary: Array<{ label: string; quantity: number; amount: number }>;
  voluntaryTotal: number;
  netToPay: number;
  employer: { nationalInsurance: number; pension: number; severance: number; totalCost: number };
  info: {
    hours: number; days: number; hourlyMinimum: number; monthlyMinimum: number; dailyRate: number; hourlyRate: number;
    standardDays: number; standardHours: number; marginalRate: number; creditPoints: number; personalCredit: number;
    unratedQuantities: number;
  };
  balances: { vacation: BalanceRow; sick: BalanceRow; vacationAccrual: number; sickAccrual: number };
  ytd: YearToDate;
};

const round2 = (v: number) => Math.round(v * 100) / 100;
const round0 = (v: number) => Math.round(v);
const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** מס לפי מדרגות על הכנסה, כשכל תקרה מוכפלת ב-scale (מספר החודשים בחישוב המצטבר). */
export function bracketTax(income: number, brackets: TaxBracket[], scale = 1): number {
  let tax = 0;
  let floor = 0;
  for (const b of brackets) {
    const ceiling = b.upTo === null ? Infinity : b.upTo * scale;
    if (income <= floor) break;
    tax += (Math.min(income, ceiling) - floor) * b.rate / 100;
    floor = ceiling;
  }
  return tax;
}

export function marginalRate(income: number, brackets: TaxBracket[]): number {
  return (brackets.find(b => b.upTo === null || income <= b.upTo) ?? brackets.at(-1)!).rate;
}

/** דמי ביטוח לפי מדרגה מופחתת ומלאה, עד ההכנסה המרבית החייבת. */
export function twoTier(income: number, threshold: number, max: number, reducedPct: number, fullPct: number): number {
  const capped = Math.max(0, Math.min(income, max));
  return Math.min(capped, threshold) * reducedPct / 100 + Math.max(0, capped - threshold) * fullPct / 100;
}

/** ותק מתאריך תחילת העבודה ועד סוף החודש: שנים, חודשים וימים. */
export function seniority(startDate: string | null, period: string): { years: number; months: number; days: number } | null {
  if (!startDate) return null;
  const [y, m] = period.split("-").map(Number) as [number, number];
  const end = new Date(Date.UTC(y, m, 0));
  const start = new Date(`${startDate}T00:00:00Z`);
  if (!(start <= end)) return { years: 0, months: 0, days: 0 };
  let years = end.getUTCFullYear() - start.getUTCFullYear();
  let months = end.getUTCMonth() - start.getUTCMonth();
  let days = end.getUTCDate() - start.getUTCDate() + 1;
  if (days < 0) { months -= 1; days += new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 0)).getUTCDate(); }
  if (months < 0) { years -= 1; months += 12; }
  return { years, months, days };
}

export function calculatePayslip(input: PayslipInput): PayslipCalc {
  const { rates, worker, work, ytd } = input;
  const month = Number(input.period.slice(5, 7));
  const minimum = minimumWageFor(rates, month);

  // תשלומים
  const earnings: PayslipLine[] = [];
  if (worker.payType === "MONTHLY") {
    const salary = worker.monthlySalary ?? 0;
    earnings.push({ label: "שכר יסוד", quantity: 1, rate: salary, amount: round2(salary) });
  } else {
    const baseExact = work.hours * minimum.hourly;
    if (work.hours > 0) earnings.push({ label: "שכר יסוד", quantity: round2(work.hours), rate: minimum.hourly, amount: round0(baseExact) });
    const bonus = round2(work.pieceEarnings - baseExact);
    if (bonus > 0) earnings.push({ label: "בונוס עמידה ביעדים", quantity: 1, rate: bonus, amount: round0(bonus) });
  }
  for (const a of input.adjustments.filter(a => a.kind === "EARNING")) earnings.push({ label: a.label, quantity: 1, rate: a.amount, amount: round2(a.amount) });
  const gross = round2(earnings.reduce((sum, l) => sum + l.amount, 0));
  const taxable = gross;

  // פנסיה (חלק העובד/ת מנוכה מהשכר, חלק המעסיק והפיצויים הם עלות מעסיק)
  const pensionEmployee = worker.pensionEnabled ? round0(gross * worker.pensionEmployeePct / 100) : 0;
  const pensionEmployer = worker.pensionEnabled ? round0(gross * worker.pensionEmployerPct / 100) : 0;
  const severance = worker.pensionEnabled ? round0(gross * worker.severancePct / 100) : 0;

  // מס הכנסה — חישוב מצטבר מתחילת שנת המס
  const personalCredit = round2(worker.creditPoints * rates.creditPointMonthly);
  const pensionCreditBase = Math.min(pensionEmployee, Math.min(gross, rates.pensionCreditSalaryCap) * 0.07);
  const pensionCredit = pensionCreditBase * rates.pensionCreditPct / 100;
  let incomeTax = 0;
  if (worker.taxMode === "FIXED") incomeTax = round0(taxable * (worker.fixedTaxPct ?? 0) / 100);
  else if (worker.taxMode === "BRACKETS") {
    const months = ytd.months + 1;
    const cumulativeTax = bracketTax(ytd.taxable + taxable, rates.taxBrackets, months) - (ytd.personalCredit + personalCredit) - pensionCredit;
    incomeTax = Math.max(0, round0(Math.max(0, cumulativeTax) - ytd.incomeTax));
  }

  const nationalInsurance = round0(twoTier(gross, rates.blReducedThreshold, rates.blMaxIncome, rates.employeeBlReducedPct, rates.employeeBlFullPct));
  const health = round0(twoTier(gross, rates.blReducedThreshold, rates.blMaxIncome, rates.employeeHealthReducedPct, rates.employeeHealthFullPct));
  const employerBl = round2(twoTier(gross, rates.blReducedThreshold, rates.blMaxIncome, rates.employerBlReducedPct, rates.employerBlFullPct));

  const mandatory = [
    ...(incomeTax ? [{ label: "מס הכנסה", amount: incomeTax }] : []),
    { label: "ביטוח לאומי", amount: nationalInsurance },
    { label: "דמי בריאות", amount: health },
    ...(pensionEmployee ? [{ label: worker.pensionFund ? `פנסיה - ${worker.pensionFund}` : "פנסיה עובד", amount: pensionEmployee }] : []),
  ];
  const mandatoryTotal = round2(mandatory.reduce((s, d) => s + d.amount, 0));
  const net = round2(gross - mandatoryTotal);

  const voluntary = [
    ...(input.housingDeduction > 0 ? [{ label: "ניכוי מגורים", quantity: 1, amount: round2(input.housingDeduction) }] : []),
    ...input.adjustments.filter(a => a.kind === "DEDUCTION").map(a => ({ label: a.label, quantity: a.amount < 0 ? -1 : 1, amount: round2(a.amount) })),
  ];
  const voluntaryTotal = round2(voluntary.reduce((s, d) => s + d.amount, 0));
  const netToPay = round2(net - voluntaryTotal);

  // צבירת חופשה ומחלה: חודש מלא = שעות התקן; עובד/ת חודשי/ת צובר/ת חודש מלא
  const fraction = worker.payType === "MONTHLY" ? 1 : Math.min(1, work.hours / rates.standardHours);
  const vacationAccrual = round3(fraction * rates.vacationDaysPerYear / 12);
  const sickAccrual = round3(fraction * rates.sickDaysPerMonth);
  const row = (previous: number, accrued: number, used: number): BalanceRow => ({ previous: round2(previous), accrued, used, balance: round2(previous + accrued - used) });

  const hourlyRate = worker.payType === "MONTHLY" ? round2((worker.monthlySalary ?? 0) / rates.standardHours) : minimum.hourly;
  const dailyRate = worker.payType === "MONTHLY" ? round2((worker.monthlySalary ?? 0) / rates.standardDays) : round2(minimum.monthly / rates.standardDays);

  return {
    period: input.period,
    earnings,
    gross,
    taxable,
    incomeTax,
    nationalInsurance,
    health,
    pensionEmployee,
    mandatory,
    mandatoryTotal,
    net,
    voluntary,
    voluntaryTotal,
    netToPay,
    employer: { nationalInsurance: employerBl, pension: pensionEmployer, severance, totalCost: round2(gross + employerBl + pensionEmployer + severance) },
    info: {
      hours: round2(work.hours), days: work.days, hourlyMinimum: minimum.hourly, monthlyMinimum: minimum.monthly, dailyRate, hourlyRate,
      standardDays: rates.standardDays, standardHours: rates.standardHours, marginalRate: worker.taxMode === "FIXED" ? (worker.fixedTaxPct ?? 0) : marginalRate(taxable, rates.taxBrackets),
      creditPoints: worker.creditPoints, personalCredit, unratedQuantities: work.unratedQuantities,
    },
    balances: {
      vacation: row(input.previousBalances.vacation, vacationAccrual, input.vacationUsed),
      sick: row(input.previousBalances.sick, sickAccrual, input.sickUsed),
      vacationAccrual,
      sickAccrual,
    },
    ytd: {
      months: ytd.months + 1,
      gross: round2(ytd.gross + gross),
      taxable: round2(ytd.taxable + taxable),
      incomeTax: round2(ytd.incomeTax + incomeTax),
      nationalInsurance: round2(ytd.nationalInsurance + nationalInsurance),
      health: round2(ytd.health + health),
      personalCredit: round2(ytd.personalCredit + personalCredit),
    },
  };
}
