import type { AppDb } from "@/lib/db";

export type PayrollSummary = { total: number; workers: number; shifts: number; unratedQuantities: number };

export class PayrollService {
  constructor(private db: AppDb) {}

  // שכר העובדים מהמשמרות, באותו חישוב כמו בדוח העובדים: כמות × תעריף העובד ליחידה בחלקה (כולל תמחור מדורג),
  // במשמרות שנסגרו ובמשמרות שפורסמו ותאריכן עבר. לפי תאריך המשמרת; טווח חסר = ללא הגבלה (end אינו כלול)
  summary(today: string, range: { start?: string; end?: string } = {}): PayrollSummary {
    const where = ["s.status IN ('PUBLISHED','COMPLETED')", "(s.date<? OR s.status='COMPLETED')"];
    const params: string[] = [today];
    if (range.start) { where.push("s.date>=?"); params.push(range.start); }
    if (range.end) { where.push("s.date<?"); params.push(range.end); }
    const row = this.db.prepare(
      `SELECT COALESCE(SUM(CASE WHEN r.field_id IS NOT NULL THEN unit_amount(q.quantity,r.rate_nis,r.tiers) END),0) total,
              COUNT(DISTINCT CASE WHEN r.field_id IS NOT NULL THEN q.user_id END) workers,
              COUNT(DISTINCT CASE WHEN r.field_id IS NOT NULL THEN q.shift_id END) shifts,
              SUM(CASE WHEN r.field_id IS NULL AND q.quantity>0 THEN 1 ELSE 0 END) unrated
       FROM quantities q
       JOIN shifts s ON s.id=q.shift_id
       JOIN shift_pickers sp ON sp.shift_id=q.shift_id AND sp.user_id=q.user_id
       LEFT JOIN field_unit_rates r ON r.field_id=s.plantation_field_id AND r.unit=q.unit
       WHERE ${where.join(" AND ")}`
    ).get(...params) as { total: number; workers: number; shifts: number; unrated: number | null };
    return { total: Math.round(row.total * 100) / 100, workers: row.workers, shifts: row.shifts, unratedQuantities: row.unrated ?? 0 };
  }
}
