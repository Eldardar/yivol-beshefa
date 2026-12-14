import { EXPENSE_SECTION_LABEL, isExpenseSection, type ExpenseRow, type ExpenseSection } from "@/lib/expenses";
import type { Period } from "@/lib/period";
import { HEBREW_MONTHS } from "@/lib/dates";
import type { Unit } from "@/lib/units";
import type { PayrollSummary } from "@/lib/services/payroll";

// ---------- הכנסות ----------
// הכנסת החברה ממשמרת: התוצאה הסופית שהמנהל הזין בסיום המשמרת × הכנסת החברה ליחידה בחלקה.
// יחידה ללא תעריף בחלקה נשארת בפירוט עם סכום חסר, ואינה נספרת בסה"כ.
export type IncomeLine = { unit: Unit; quantity: number; rate: number | null; amount: number | null };
export type IncomeShift = {
  shiftId: number;
  date: string;
  farmId: number;
  farmName: string;
  fieldLabel: string;
  lines: IncomeLine[];
  total: number;
  missingRates: number;
};

export function incomeTotal(shifts: IncomeShift[]): number {
  return round2(shifts.reduce((sum, s) => sum + s.total, 0));
}

export function incomeByFarm(shifts: IncomeShift[]): Array<{ farmId: number; farmName: string; shifts: number; total: number }> {
  const byFarm = new Map<number, { farmId: number; farmName: string; shifts: number; total: number }>();
  for (const s of shifts) {
    const entry = byFarm.get(s.farmId) ?? { farmId: s.farmId, farmName: s.farmName, shifts: 0, total: 0 };
    entry.shifts += 1;
    entry.total = round2(entry.total + s.total);
    byFarm.set(s.farmId, entry);
  }
  return [...byFarm.values()].sort((a, b) => b.total - a.total || a.farmName.localeCompare(b.farmName, "he"));
}

// ---------- הוצאות ----------
// סכום ההוצאה בדוח רווח והפסד — ללא מע"מ (מע"מ תשומות אינו הוצאה). בהיעדר סכום לפני מע"מ: הסכום הכולל פחות המע"מ;
// קבלה מעוסק פטור (ללא מע"מ) נרשמת במלואה.
export function expenseNetAmount(row: Pick<ExpenseRow, "amount_before_vat" | "total_ils" | "vat">): number | null {
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const beforeVat = num(row.amount_before_vat);
  if (beforeVat != null) return beforeVat;
  const total = num(row.total_ils);
  if (total == null) return null;
  return round2(total - (num(row.vat) ?? 0));
}

export { EXPENSE_SECTION_LABEL, type ExpenseSection };

// הסעיף שנבחר בהוצאה קובע. בלי בחירה — ניחוש לפי מילות מפתח בשדות הסיווג של ההוצאה (סוג הוצאה, קטגוריה, מחלקה, סיווג מס, תחום, פרטים, ספק).
// הסדר קובע: מימון, שיווק, עלות השירותים — ומה שלא זוהה נרשם בהנהלה וכלליות.
const SECTION_KEYWORDS: Array<[ExpenseSection, string[]]> = [
  ["FINANCE", ["מימון", "ריבית", "עמלה", "עמלות", "בנק", "הפרשי שער", "הפרשי הצמדה", "סליקה"]],
  ["SELLING", ["שיווק", "פרסום", "מודעה", "מודעות", "קידום", "מיתוג", "יחסי ציבור", "כנס", "תערוכה"]],
  ["COST_OF_REVENUE", [
    "שכר", "משכורת", "עובדים", "כוח אדם", "קבלן", "קטיף", "חקלא", "דלק", "סולר", "בנזין", "הסעה", "הסעות", "תחבורה",
    "הובלה", "רכב", "אוטובוס", "מיניבוס", "ציוד", "כלי עבודה", "ארגז", "ארגזים", "דליים", "מגורים", "לינה", "דיור", "כלכלה", "מזון", "ביגוד", "בטיחות",
  ]],
];

function classificationText(row: ExpenseRow): string {
  return [row.expense_type, row.secondary_category, row.business_department, row.tax_classification, row.execution_area, row.business_type, row.details, row.supplier_name]
    .filter(v => typeof v === "string" && v.trim())
    .join(" ");
}

export function classifyExpense(row: ExpenseRow): ExpenseSection {
  if (isExpenseSection(row.pl_section)) return row.pl_section;
  const text = classificationText(row);
  for (const [section, words] of SECTION_KEYWORDS) if (words.some(word => text.includes(word))) return section;
  return "ADMIN";
}

// שורת פירוט בתוך הסעיף: סוג ההוצאה, ואם אין — הקטגוריה המשנית
export function expenseLineLabel(row: ExpenseRow): string {
  for (const v of [row.expense_type, row.secondary_category]) if (typeof v === "string" && v.trim()) return v.trim();
  return "שונות";
}

// ---------- דוח רווח והפסד ----------
export type StatementLine = { label: string; amount: number };
// סעיפי הדוח — כל הסעיפים פרט ל-PAYROLL, שאינו סעיף אלא סימון של הוצאה שכבר נספרה
type ReportSection = Exclude<ExpenseSection, "PAYROLL">;
export type StatementSection = { key: ReportSection; label: string; lines: StatementLine[]; total: number };
export type ProfitAndLoss = {
  revenue: number;
  costOfRevenue: StatementSection;
  grossProfit: number;
  selling: StatementSection;
  admin: StatementSection;
  operatingProfit: number;
  finance: StatementSection;
  profitBeforeTax: number;
  expenseCount: number;
  // הוצאות ללא סכום — אינן נכללות, ומוצגות כהערה
  expensesWithoutAmount: number;
  // הוצאות ללא סעיף שנבחר, שסווגו לפי מילות מפתח
  expensesGuessed: number;
  shiftsMissingRates: number;
  // שכר העובדים מהמשמרות (שורה ראשונה בעלות השירותים), והוצאות שסומנו כתשלום שכר ולכן לא נספרו שוב
  payroll: PayrollSummary;
  payrollExpensesExcluded: number;
};

export const PAYROLL_LINE_LABEL = "שכר עובדים (מהמשמרות)";
const NO_PAYROLL: PayrollSummary = { total: 0, workers: 0, shifts: 0, unratedQuantities: 0 };

export function buildProfitAndLoss(shifts: IncomeShift[], expenses: ExpenseRow[], payroll: PayrollSummary = NO_PAYROLL): ProfitAndLoss {
  const buckets: Record<ReportSection, Map<string, number>> = { COST_OF_REVENUE: new Map(), SELLING: new Map(), ADMIN: new Map(), FINANCE: new Map() };
  let expensesWithoutAmount = 0;
  let expensesGuessed = 0;
  let payrollExpensesExcluded = 0;
  for (const row of expenses) {
    if (row.pl_section === "PAYROLL") { payrollExpensesExcluded += 1; continue; }
    const amount = expenseNetAmount(row);
    if (amount == null) { expensesWithoutAmount += 1; continue; }
    if (!isExpenseSection(row.pl_section)) expensesGuessed += 1;
    const lines = buckets[classifyExpense(row) as ReportSection];
    const label = expenseLineLabel(row);
    lines.set(label, round2((lines.get(label) ?? 0) + amount));
  }
  const section = (key: ReportSection): StatementSection => {
    const lines = [...buckets[key].entries()].map(([label, amount]) => ({ label, amount })).sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label, "he"));
    if (key === "COST_OF_REVENUE" && payroll.total !== 0) lines.unshift({ label: PAYROLL_LINE_LABEL, amount: payroll.total });
    return { key, label: EXPENSE_SECTION_LABEL[key], lines, total: round2(lines.reduce((sum, l) => sum + l.amount, 0)) };
  };
  const revenue = incomeTotal(shifts);
  const costOfRevenue = section("COST_OF_REVENUE");
  const selling = section("SELLING");
  const admin = section("ADMIN");
  const finance = section("FINANCE");
  const grossProfit = round2(revenue - costOfRevenue.total);
  const operatingProfit = round2(grossProfit - selling.total - admin.total);
  return {
    revenue, costOfRevenue, grossProfit, selling, admin, operatingProfit, finance,
    profitBeforeTax: round2(operatingProfit - finance.total),
    expenseCount: expenses.length - expensesWithoutAmount - payrollExpensesExcluded,
    expensesWithoutAmount,
    expensesGuessed,
    payroll,
    payrollExpensesExcluded,
    shiftsMissingRates: shifts.filter(s => s.missingRates > 0).length,
  };
}

// תקופת השוואה — התקופה המקבילה אשתקד, כמקובל בדוחות כספיים. ב"כל הזמנים" אין השוואה.
export function comparativePeriod(period: Period): { range: { start: string; end: string }; label: string } | null {
  const shiftYear = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
    // 29 בפברואר → 28 בפברואר בשנה לא מעוברת
    const date = new Date(Date.UTC(y - 1, m - 1, d));
    if (date.getUTCMonth() !== m - 1) date.setUTCDate(0);
    return date.toISOString().slice(0, 10);
  };
  const { start, end } = period.range;
  if (!start || !end) return null;
  const range = { start: shiftYear(start), end: shiftYear(end) };
  switch (period.view) {
    case "year": return { range, label: String(period.year - 1) };
    case "month": return { range, label: `${HEBREW_MONTHS[period.month - 1]} ${period.year - 1}` };
    default: return { range, label: `${dmy(shiftYear(period.from))} עד ${dmy(shiftYear(period.to))}` };
  }
}

// חלק מההכנסות; ללא הכנסות אין משמעות לאחוז
export function shareOfRevenue(amount: number, revenue: number): number | null {
  return revenue > 0 ? amount / revenue : null;
}

const dmy = (iso: string) => `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// שורות הדוח לתצוגה ולייצוא — מקור אחד, כך שהעמוד והאקסל זהים
export type StatementRowKind = "line" | "section" | "detail" | "subtotal" | "total";
export type StatementRow = { label: string; kind: StatementRowKind; current: number | null; prior: number | null; note?: string };

export function statementRows(current: ProfitAndLoss, prior: ProfitAndLoss | null): StatementRow[] {
  const rows: StatementRow[] = [
    { label: "הכנסות ממתן שירותים", kind: "line", current: current.revenue, prior: prior?.revenue ?? null, note: "1" },
  ];
  const section = (pick: (p: ProfitAndLoss) => StatementSection, note: string) => {
    const cur = pick(current);
    const old = prior ? pick(prior) : null;
    rows.push({ label: cur.label, kind: "section", current: cur.total, prior: old?.total ?? null, note });
    const labels = [...new Set([...cur.lines.map(l => l.label), ...(old?.lines.map(l => l.label) ?? [])])];
    for (const label of labels) {
      rows.push({
        label,
        kind: "detail",
        current: cur.lines.find(l => l.label === label)?.amount ?? 0,
        prior: old ? (old.lines.find(l => l.label === label)?.amount ?? 0) : null,
      });
    }
  };
  section(p => p.costOfRevenue, "2");
  rows.push({ label: "רווח (הפסד) גולמי", kind: "subtotal", current: current.grossProfit, prior: prior?.grossProfit ?? null });
  section(p => p.selling, "2");
  section(p => p.admin, "2");
  rows.push({ label: "רווח (הפסד) תפעולי", kind: "subtotal", current: current.operatingProfit, prior: prior?.operatingProfit ?? null });
  section(p => p.finance, "2");
  rows.push({ label: "רווח (הפסד) לפני מסים על הכנסה", kind: "total", current: current.profitBeforeTax, prior: prior?.profitBeforeTax ?? null });
  return rows;
}

// תצוגה חשבונאית: ש"ח שלמים, שלילי בסוגריים, אפס כמקף
export function formatAccounting(n: number | null): string {
  if (n == null) return "";
  const rounded = Math.round(n);
  if (rounded === 0) return "-";
  const text = Math.abs(rounded).toLocaleString("he-IL");
  return rounded < 0 ? `(${text})` : text;
}

// ביאורים לדוח — אותו נוסח בעמוד ובאקסל
export function statementNotes(current: ProfitAndLoss): string[] {
  return [
    "הכנסות ממתן שירותים: הכנסת החברה ממשמרות שנסגרו בתקופה — התוצאה הסופית שהוזנה בסיום המשמרת × הכנסת החברה ליחידה בחלקה, לפי תאריך המשמרת." +
      (current.shiftsMissingRates > 0 ? ` ב-${current.shiftsMissingRates} משמרות יש יחידות ללא תעריף, והן אינן נכללות.` : ""),
    "הוצאות: מתוך עמוד ההוצאות, לפי תאריך העסקה בחשבונית, בסכום לפני מע\"מ. כל הוצאה נרשמת בסעיף שנבחר לה בעמוד ההוצאות." +
      (current.expensesGuessed > 0 ? ` ל-${current.expensesGuessed} הוצאות לא נבחר סעיף, והן סווגו אוטומטית לפי סוג ההוצאה והפרטים שלה (ומה שלא זוהה — בהנהלה וכלליות).` : "") +
      (current.expensesWithoutAmount > 0 ? ` ${current.expensesWithoutAmount} הוצאות ללא סכום אינן נכללות.` : ""),
    `שכר עובדים: מחושב מהמשמרות כמו בדוח העובדים — הכמות של כל עובד × תעריף העובד ליחידה בחלקה, במשמרות שנסגרו ובמשמרות שפורסמו ותאריכן עבר` +
      (current.payroll.total ? ` (${current.payroll.workers} עובדים, ${current.payroll.shifts} משמרות)` : "") +
      ". זהו השכר ברוטו לעובד, ללא עלויות מעביד (ביטוח לאומי, פנסיה) שלא נרשמו כהוצאה." +
      (current.payroll.unratedQuantities > 0 ? ` ${current.payroll.unratedQuantities} דיווחי כמות ביחידות ללא תעריף עובד אינם נכללים.` : "") +
      (current.payrollExpensesExcluded > 0 ? ` ${current.payrollExpensesExcluded} הוצאות שסומנו כ"שכר עובדים" אינן נספרות שוב.` : ""),
    "הדוח אינו כולל פחת והוצאות מסים על הכנסה.",
  ];
}
