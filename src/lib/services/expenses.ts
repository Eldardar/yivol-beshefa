import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { AppDb } from "@/lib/db";
import { jerusalemDate, monthRange } from "@/lib/dates";
import { ExpenseCategoryService } from "@/lib/services/expense-categories";
import { EDITABLE_FIELDS, EXPENSE_FIELDS, EXPENSE_FILE_TYPES, type ExpenseFileType, type ExpenseRow, type ExpenseSource, type ExpenseValues } from "@/lib/expenses";

const dateValue = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "תאריך אינו תקין");
const emptyToNull = (value: unknown) => (value === undefined || value === null || (typeof value === "string" && value.trim() === "") ? null : value);

const valuesSchema = z.object(
  Object.fromEntries(
    EXPENSE_FIELDS.map(field => {
      const base =
        field.kind === "date" ? dateValue
        : field.kind === "number" ? z.coerce.number().finite(`${field.label} אינו מספר תקין`)
        : field.kind === "select" ? z.string().trim().refine(value => Object.hasOwn(field.options, value), `${field.label} אינו ערך תקין`)
        : z.string().trim().max(field.kind === "longtext" ? 5000 : 500);
      return [field.key, z.preprocess(emptyToNull, base.nullable()).optional()];
    })
  )
) as z.ZodType<ExpenseValues>;

const ROW_COLUMNS = `id,source,file_path IS NOT NULL has_file,file_mime,created_at,updated_at,${EXPENSE_FIELDS.map(field => field.key).join(",")}`;

const EXTENSIONS: Record<ExpenseFileType, string> = { "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp", "application/pdf": "pdf" };

export function isExpenseFileType(value: string): value is ExpenseFileType {
  return (EXPENSE_FILE_TYPES as readonly string[]).includes(value);
}

// הקבצים נשמרים ליד מסד הנתונים, על אותו אחסון מתמיד
export function expenseFilesDir(): string {
  const dbPath = process.env.DATABASE_PATH || "./data/yivol.sqlite";
  return path.resolve(path.dirname(dbPath), "expense-files");
}

export type ExpenseFile = { bytes: Buffer; mime: ExpenseFileType };

export class ExpenseService {
  constructor(private readonly db: AppDb, private readonly filesDir = expenseFilesDir()) {}

  create(actorId: number, source: ExpenseSource, input: unknown, file?: ExpenseFile, options: { extractionFailed?: boolean } = {}): number {
    const values = valuesSchema.parse(input ?? {});
    this.assertCategory(values.category);
    if (values.invoice_date && values.tax_year == null) values.tax_year = Number(values.invoice_date.toString().slice(0, 4));
    values.processing_date = jerusalemDate();

    const keys = EXPENSE_FIELDS.map(field => field.key);
    return this.db.transaction(() => {
      const result = this.db
        .prepare(`INSERT INTO expenses(source,created_by,extraction_failed,updated_at,${keys.join(",")}) VALUES(?,?,?,CURRENT_TIMESTAMP,${keys.map(() => "?").join(",")})`)
        .run(source, actorId, options.extractionFailed ? 1 : 0, ...keys.map(key => values[key] ?? null));
      const id = Number(result.lastInsertRowid);
      if (file) {
        const name = `expense-${id}.${EXTENSIONS[file.mime]}`;
        fs.mkdirSync(this.filesDir, { recursive: true, mode: 0o700 });
        fs.writeFileSync(path.join(this.filesDir, name), file.bytes, { mode: 0o600 });
        this.db
          .prepare("UPDATE expenses SET file_path=?,file_mime=?,new_file_name=?,file_link=? WHERE id=?")
          .run(name, file.mime, name, `/api/admin/expenses/${id}/file`, id);
      }
      this.db.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)").run(actorId, "CREATE", "EXPENSE", id);
      return id;
    })();
  }

  // עדכון ידני (למשל השלמת הוצאה שהחילוץ שלה נכשל) — מסיר את סימון הכישלון
  update(actorId: number, id: number, input: unknown): void {
    const values = valuesSchema.parse(input ?? {});
    const current = this.db.prepare("SELECT category FROM expenses WHERE id=?").get(id) as { category: string | null } | undefined;
    if (!current) throw new Error("ההוצאה לא נמצאה");
    this.assertCategory(values.category, current.category);
    if (values.invoice_date && values.tax_year == null) values.tax_year = Number(values.invoice_date.toString().slice(0, 4));
    const keys = EDITABLE_FIELDS.map(field => field.key);
    this.db.transaction(() => {
      const result = this.db
        .prepare(`UPDATE expenses SET ${keys.map(key => `${key}=?`).join(",")},extraction_failed=0,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
        .run(...keys.map(key => values[key] ?? null), id);
      if (result.changes !== 1) throw new Error("ההוצאה לא נמצאה");
      this.db.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)").run(actorId, "UPDATE", "EXPENSE", id);
    })();
  }

  categoryNames(): string[] {
    return new ExpenseCategoryService(this.db).names();
  }

  // קטגוריה חייבת להיות ברשימה; קטגוריה שכבר נמחקה מהרשימה נשארת תקינה בהוצאה שכבר סווגה בה
  private assertCategory(value: string | number | null | undefined, current: string | null = null): void {
    if (value == null || value === current) return;
    if (!this.categoryNames().includes(String(value))) throw new Error("הקטגוריה אינה ברשימת הקטגוריות");
  }

  // מחיקה לצמיתות, כולל קובץ המקור מהדיסק
  delete(actorId: number, id: number): void {
    const file = this.getFile(id);
    this.db.transaction(() => {
      const result = this.db.prepare("DELETE FROM expenses WHERE id=?").run(id);
      if (result.changes !== 1) throw new Error("ההוצאה לא נמצאה");
      this.db.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)").run(actorId, "DELETE", "EXPENSE", id);
    })();
    if (file) fs.rmSync(file.path, { force: true });
  }

  // הוצאה משויכת לתקופה לפי תאריך העסקה, ובהיעדרו לפי מועד ההוספה. כל השדות — לפירוט המורחב ולייצוא.
  // הוצאות שהחילוץ שלהן נכשל ממתינות ברשימה נפרדת עד להשלמתן. טווח חסר = ללא הגבלה (end אינו כלול)
  list(range: { start?: string; end?: string } = {}): ExpenseRow[] {
    const day = "COALESCE(invoice_date,substr(created_at,1,10))";
    const where = ["extraction_failed=0"];
    const params: string[] = [];
    if (range.start) { where.push(`${day}>=?`); params.push(range.start); }
    if (range.end) { where.push(`${day}<?`); params.push(range.end); }
    return this.db.prepare(`SELECT ${ROW_COLUMNS} FROM expenses WHERE ${where.join(" AND ")} ORDER BY ${day},id`).all(...params) as ExpenseRow[];
  }

  listForMonth(year: number, month: number): ExpenseRow[] {
    return this.list(monthRange(year, month));
  }

  listFailed(): ExpenseRow[] {
    return this.db.prepare(`SELECT ${ROW_COLUMNS} FROM expenses WHERE extraction_failed=1 ORDER BY created_at DESC,id DESC`).all() as ExpenseRow[];
  }

  getFile(id: number): { path: string; mime: string; name: string } | undefined {
    const row = this.db.prepare("SELECT file_path,file_mime FROM expenses WHERE id=?").get(id) as { file_path: string | null; file_mime: string | null } | undefined;
    if (!row?.file_path || !row.file_mime) return undefined;
    return { path: path.join(this.filesDir, path.basename(row.file_path)), mime: row.file_mime, name: row.file_path };
  }
}
