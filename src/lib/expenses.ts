import { resolvePeriod, type Period, type PeriodQuery } from "@/lib/period";

// הגדרת שדות ההוצאה — מקור יחיד לטופס, לטבלה, לשמירה ולחילוץ האוטומטי
// category — בחירה מרשימת הקטגוריות שהמנהל עורך ב"הגדרות סביבה" (נשמרת כטקסט)
export type ExpenseFieldKind = "date" | "text" | "longtext" | "number" | "select" | "category";
export type ExpenseField = { key: string; label: string; kind: ExpenseFieldKind; options?: Readonly<Record<string, string>> };

// סעיפי דוח רווח והפסד לפי המבנה המקובל בישראל (תקני הוועדה לתקינה חשבונאית, טופס 6111)
// PAYROLL: תשלום שכר לעובדים — השכר נספר בדוח מתוך המשמרות, ולכן הוצאה כזו אינה נספרת שוב
export const EXPENSE_SECTIONS = ["COST_OF_REVENUE", "SELLING", "ADMIN", "FINANCE", "PAYROLL"] as const;
export type ExpenseSection = (typeof EXPENSE_SECTIONS)[number];
export const EXPENSE_SECTION_LABEL: Record<ExpenseSection, string> = {
  COST_OF_REVENUE: "עלות השירותים",
  SELLING: "הוצאות מכירה ושיווק",
  ADMIN: "הוצאות הנהלה וכלליות",
  FINANCE: "הוצאות מימון, נטו",
  PAYROLL: "שכר עובדים (נספר מהמשמרות)",
};
export const isExpenseSection = (value: unknown): value is ExpenseSection => (EXPENSE_SECTIONS as readonly unknown[]).includes(value);

export const EXPENSE_FIELDS = [
  { key: "invoice_date", label: "תאריך עסקה בחשבונית", kind: "date" },
  { key: "business_type", label: "סוג העסק", kind: "text" },
  { key: "business_department", label: "מחלקה בעסק", kind: "text" },
  { key: "secondary_category", label: "קטגוריה משנית", kind: "text" },
  { key: "execution_area", label: "תחום ביצוע", kind: "text" },
  { key: "trip", label: "טיול", kind: "text" },
  { key: "supplier_name", label: "שם הספק", kind: "text" },
  { key: "invoice_number", label: "מספר חשבונית", kind: "text" },
  { key: "details", label: "פרטים מהות ההוצאה", kind: "longtext" },
  { key: "category", label: "קטגוריה", kind: "category" },
  { key: "transaction_currency", label: "מטבע עסקה", kind: "text" },
  { key: "exchange_rate", label: "שער המרה לשקל בתאריך החשבונית", kind: "number" },
  { key: "amount_transaction_currency", label: "סכום במטבע עסקה", kind: "number" },
  { key: "amount_before_vat", label: "סכום לפני מע״מ בשקלים", kind: "number" },
  { key: "vat", label: "מע״מ", kind: "number" },
  { key: "total_ils", label: "סכום כולל בש״ח", kind: "number" },
  { key: "payment_currency", label: "מטבע תשלום", kind: "text" },
  { key: "payment_date", label: "תאריך תשלום", kind: "date" },
  { key: "paying_account", label: "חשבון המשלם", kind: "text" },
  { key: "payment_method", label: "אופן תשלום", kind: "text" },
  { key: "invoice_type", label: "סוג חשבונית", kind: "text" },
  { key: "tax_classification", label: "סיווג מס", kind: "text" },
  { key: "expense_type", label: "סוג הוצאה", kind: "text" },
  { key: "pl_section", label: "סעיף בדוח רווח והפסד", kind: "select", options: EXPENSE_SECTION_LABEL },
  { key: "personal_area", label: "אזור אישי", kind: "text" },
  { key: "statement_line_date", label: "תאריך שורה באשראי או בנק", kind: "date" },
  { key: "has_local_file", label: "יש קובץ במחשב", kind: "text" },
  { key: "report_folder", label: "תיקיית דיווח", kind: "text" },
  { key: "in_ledger", label: "מופיע בכרטסת", kind: "text" },
  { key: "ledger_line", label: "שורה בכרטסת", kind: "text" },
  { key: "tax_year", label: "שנת מס", kind: "number" },
  { key: "handling_status", label: "סטטוס טיפול", kind: "text" },
  { key: "extra_details", label: "פירוט נוסף", kind: "longtext" },
  { key: "processing_date", label: "תאריך עיבוד", kind: "date" },
  { key: "new_file_name", label: "שם קובץ חדש", kind: "text" },
  { key: "file_link", label: "קישור לקובץ", kind: "text" },
  { key: "review_notes", label: "הערות לבדיקה", kind: "longtext" },
] as const satisfies readonly ExpenseField[];

export type ExpenseFieldKey = (typeof EXPENSE_FIELDS)[number]["key"];

// ערך לתצוגה: בשדה בחירה — התווית של האפשרות
export function expenseOptionLabel(field: ExpenseField, value: string | number | null | undefined): string | null {
  if (value == null || value === "") return null;
  return field.options?.[String(value)] ?? String(value);
}
export type ExpenseValues = Partial<Record<ExpenseFieldKey, string | number | null>>;
export type ExpenseSource = "MANUAL" | "CAMERA" | "UPLOAD";

// מועדי יצירה ועדכון — נשמרים אוטומטית ב-UTC
export const EXPENSE_TIMESTAMPS = [
  { key: "created_at", label: "מועד יצירה" },
  { key: "updated_at", label: "מועד עדכון אחרון" },
] as const;

export const EXPENSE_SOURCE_LABEL: Record<ExpenseSource, string> = { MANUAL: "ידני", CAMERA: "צילום", UPLOAD: "קובץ" };

// סוגי קבצים ש-Claude יודע לקרוא: תמונות ו-PDF
export const EXPENSE_FILE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp", "application/pdf"] as const;
export type ExpenseFileType = (typeof EXPENSE_FILE_TYPES)[number];
export const MAX_EXPENSE_FILE_BYTES = 20 * 1024 * 1024;

export type ExpenseRow = { id: number; source: ExpenseSource; has_file: number; file_mime: string | null; created_at: string; updated_at: string | null } & Record<ExpenseFieldKey, string | number | null>;

// שדות שהמערכת ממלאת בעצמה (עיבוד וקובץ) ואינם נערכים ידנית
export const PLATFORM_FIELDS: ReadonlySet<ExpenseFieldKey> = new Set<ExpenseFieldKey>(["processing_date", "new_file_name", "file_link"]);
export const EDITABLE_FIELDS = EXPENSE_FIELDS.filter(field => !PLATFORM_FIELDS.has(field.key));

// תקופת התצוגה בעמוד ההוצאות — נגזרת מפרמטרי ה-URL
export function resolveExpensePeriod(query: PeriodQuery, today: string): Period {
  return resolvePeriod(query, today, { defaultView: "month" });
}
