import type { AppDb } from "@/lib/db";
import type { IncomeShift } from "@/lib/accounting";
import type { Unit } from "@/lib/units";

type Row = { shift_id: number; date: string; farm_id: number; farm_name: string; fruit_type: string; fruit_subtype: string; field_name: string; unit: Unit; actual: number; rate_nis: number | null };

export class IncomeService {
  constructor(private db: AppDb) {}

  // משמרות שהסתיימו ושהוזנה להן תוצאה סופית, לפי תאריך המשמרת. טווח חסר = ללא הגבלה (end אינו כלול)
  list(range: { start?: string; end?: string } = {}): IncomeShift[] {
    const where = ["s.status='COMPLETED'", "g.actual IS NOT NULL"];
    const params: string[] = [];
    if (range.start) { where.push("s.date>=?"); params.push(range.start); }
    if (range.end) { where.push("s.date<?"); params.push(range.end); }
    const rows = this.db.prepare(
      `SELECT s.id AS shift_id,s.date,f.id AS farm_id,f.name AS farm_name,pf.fruit_type,pf.fruit_subtype,pf.name AS field_name,g.unit,g.actual,r.rate_nis
       FROM shifts s
       JOIN shift_goals g ON g.shift_id=s.id
       JOIN plantation_fields pf ON pf.id=s.plantation_field_id
       JOIN farms f ON f.id=pf.farm_id
       LEFT JOIN field_company_rates r ON r.field_id=s.plantation_field_id AND r.unit=g.unit
       WHERE ${where.join(" AND ")}
       ORDER BY s.date,s.start_time,s.id,g.id`
    ).all(...params) as Row[];

    const shifts = new Map<number, IncomeShift>();
    for (const row of rows) {
      let shift = shifts.get(row.shift_id);
      if (!shift) {
        const crop = [row.fruit_type, row.fruit_subtype].filter(Boolean).join(" ");
        shift = { shiftId: row.shift_id, date: row.date, farmId: row.farm_id, farmName: row.farm_name, fieldLabel: [row.field_name, crop].filter(Boolean).join(" · "), lines: [], total: 0, missingRates: 0 };
        shifts.set(row.shift_id, shift);
      }
      const amount = row.rate_nis != null ? Math.round(row.actual * row.rate_nis * 100) / 100 : null;
      shift.lines.push({ unit: row.unit, quantity: row.actual, rate: row.rate_nis, amount });
      if (amount == null) shift.missingRates += 1;
      else shift.total = Math.round((shift.total + amount) * 100) / 100;
    }
    return [...shifts.values()];
  }
}
