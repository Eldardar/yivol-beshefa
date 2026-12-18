import type { AppDb } from "@/lib/db";

export type ExpenseCategory = { id: number; name: string; usage: number };

export const MAX_CATEGORY_NAME = 100;

// רשימת קטגוריות ההוצאה, שהמנהל עורך בעמוד "הגדרות סביבה".
// הוצאה שומרת את שם הקטגוריה כטקסט: מחיקה מהרשימה רק מונעת בחירה בה מעתה, וההוצאות שסווגו בה נשארות כמו שהן.
export class ExpenseCategoryService {
  constructor(private readonly db: AppDb) {}

  /** הקטגוריות לפי סדר ההוספה, עם מספר ההוצאות שסווגו בכל אחת. */
  list(): ExpenseCategory[] {
    return this.db
      .prepare("SELECT c.id,c.name,(SELECT COUNT(*) FROM expenses e WHERE e.category=c.name) usage FROM expense_categories c ORDER BY c.id")
      .all() as ExpenseCategory[];
  }

  names(): string[] {
    return (this.db.prepare("SELECT name FROM expense_categories ORDER BY id").all() as { name: string }[]).map(row => row.name);
  }

  add(actorId: number, rawName: unknown): number {
    const name = String(rawName ?? "").replace(/\s+/g, " ").trim();
    if (!name) throw new Error("יש להזין שם קטגוריה");
    if (name.length > MAX_CATEGORY_NAME) throw new Error(`שם קטגוריה יכול להכיל עד ${MAX_CATEGORY_NAME} תווים`);
    if (this.db.prepare("SELECT 1 FROM expense_categories WHERE name=?").get(name)) throw new Error("הקטגוריה כבר קיימת ברשימה");
    return this.db.transaction(() => {
      const id = Number(this.db.prepare("INSERT INTO expense_categories(name) VALUES(?)").run(name).lastInsertRowid);
      this.db.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)").run(actorId, "CREATE", "EXPENSE_CATEGORY", id);
      return id;
    })();
  }

  remove(actorId: number, id: number): void {
    this.db.transaction(() => {
      const result = this.db.prepare("DELETE FROM expense_categories WHERE id=?").run(id);
      if (result.changes !== 1) throw new Error("הקטגוריה לא נמצאה");
      this.db.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)").run(actorId, "DELETE", "EXPENSE_CATEGORY", id);
    })();
  }
}
