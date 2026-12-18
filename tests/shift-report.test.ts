import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type Database from "better-sqlite3";
import { createTestDb } from "@/lib/db";
import { renderShiftReportPdf, shiftReportData } from "@/lib/shift-report";
import { shiftFinishSchema } from "@/lib/schemas";
import { ShiftService } from "@/lib/services/shifts";

let db: Database.Database;
beforeEach(() => { db = createTestDb(); });
afterEach(() => db.close());

function setup() {
  const admin = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("מנהל", "admin@example.com", "0500000000", "ADMIN", "x").lastInsertRowid);
  const farm = Number(db.prepare("INSERT INTO farms(name,contact_person,phone,address,email) VALUES(?,?,?,?,?)").run("משק כהן", "איש", "0500000003", "כתובת", "farmer@example.com").lastInsertRowid);
  const otherFarm = Number(db.prepare("INSERT INTO farms(name,contact_person,phone,address) VALUES(?,?,?,?)").run("משק אחר", "איש", "0500000004", "כתובת").lastInsertRowid);
  const fieldA = Number(db.prepare("INSERT INTO plantation_fields(farm_id,name,fruit_type,fruit_subtype) VALUES(?,?,?,?)").run(farm, "חלקה א", "תות", "").lastInsertRowid);
  const fieldB = Number(db.prepare("INSERT INTO plantation_fields(farm_id,name,fruit_type,fruit_subtype) VALUES(?,?,?,?)").run(farm, "חלקה ב", "תות", "").lastInsertRowid);
  const fieldOther = Number(db.prepare("INSERT INTO plantation_fields(farm_id,name,fruit_type,fruit_subtype) VALUES(?,?,?,?)").run(otherFarm, "חלקה ג", "תות", "").lastInsertRowid);
  const shift = (date: string, field: number, status: string, actual: number | null) => {
    const id = Number(db.prepare("INSERT INTO shifts(date,start_time,end_time,plantation_field_id,leader_id,notes,status,created_by) VALUES(?,?,?,?,NULL,'',?,?)").run(date, "06:00", "12:00", field, status, admin).lastInsertRowid);
    db.prepare("INSERT INTO shift_goals(shift_id,unit,goal,actual) VALUES(?,?,?,?)").run(id, "KG", 100, actual);
    return id;
  };
  shift("2026-12-02", fieldA, "COMPLETED", 40);
  shift("2026-12-05", fieldB, "COMPLETED", 25); // שדה אחר של אותו חקלאי
  shift("2026-11-30", fieldA, "COMPLETED", 999); // חודש אחר
  shift("2026-12-06", fieldOther, "COMPLETED", 999); // חקלאי אחר
  shift("2026-12-07", fieldA, "CANCELLED", 999);
  const current = shift("2026-12-10", fieldA, "PUBLISHED", null);
  return { admin, current };
}

describe("דוח סיכום משמרת לחקלאי", () => {
  it("סוכם את הכמויות של החקלאי בחודש מכל החלקות, כולל המשמרת הנוכחית", () => {
    const x = setup();
    const data = shiftReportData(db, x.current, { actualStartTime: "05:30", actualEndTime: "13:15", notes: "הערה", results: [{ unit: "KG", result: 30 }] });
    expect(data.farmEmail).toBe("farmer@example.com");
    expect(data.hours).toBe(7.75);
    expect(data.delivered).toEqual([{ unit: "KG", quantity: 30 }]);
    expect(data.monthLabel).toBe("דצמבר 2026");
    expect(data.monthTotals).toEqual([{ unit: "KG", quantity: 95 }]);
    expect(data.monthShifts).toBe(3);
    expect(data.monthFields).toBe(2);
  });

  it("אחרי סגירת המשמרת אינו סופר אותה פעמיים", () => {
    const x = setup();
    const finish = { actualStartTime: "05:30", actualEndTime: "13:15", notes: "הערת סיום" };
    // משמרת בלי קוטפים לא נסגרת; מסמנים ישירות כדי לבדוק את החישוב שאחרי הסגירה
    db.prepare("UPDATE shifts SET status='COMPLETED',actual_start_time=?,actual_end_time=?,completion_notes=? WHERE id=?").run(finish.actualStartTime, finish.actualEndTime, finish.notes, x.current);
    db.prepare("UPDATE shift_goals SET actual=30 WHERE shift_id=?").run(x.current);
    const data = shiftReportData(db, x.current, { ...finish, results: [{ unit: "KG", result: 30 }] });
    expect(data.monthTotals).toEqual([{ unit: "KG", quantity: 95 }]);
    expect(data.monthShifts).toBe(3);
  });

  it("סגירת משמרת שומרת שעות בפועל והערות סיום", () => {
    const x = setup();
    const picker = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("קוטף", "p@example.com", "0500000009", "PICKER", "x").lastInsertRowid);
    db.prepare("INSERT INTO shift_pickers(shift_id,user_id) VALUES(?,?)").run(x.current, picker);
    db.prepare("INSERT INTO quantities(shift_id,user_id,quantity,unit,updated_by) VALUES(?,?,?,?,?)").run(x.current, picker, 30, "KG", x.admin);
    new ShiftService(db).transition(x.admin, x.current, "COMPLETED", { results: [{ unit: "KG", result: 30 }], finish: { actualStartTime: "05:30", actualEndTime: "13:15", notes: "הערת סיום" } });
    expect(db.prepare("SELECT actual_start_time,actual_end_time,completion_notes FROM shifts WHERE id=?").get(x.current)).toEqual({ actual_start_time: "05:30", actual_end_time: "13:15", completion_notes: "הערת סיום" });
  });

  it("מפיק PDF", async () => {
    const x = setup();
    const pdf = await renderShiftReportPdf(shiftReportData(db, x.current, { actualStartTime: "22:00", actualEndTime: "04:30", notes: "שורה ראשונה\nשורה שנייה", results: [{ unit: "KG", result: 12.5 }] }));
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("דורש כתובת כשמסמנים שליחת דוח", () => {
    expect(() => shiftFinishSchema.parse({ actualStartTime: "06:00", actualEndTime: "12:00", sendReport: true, reportEmails: [] })).toThrow("לפחות כתובת");
    expect(shiftFinishSchema.parse({ actualStartTime: "06:00", actualEndTime: "12:00", sendReport: true, reportEmails: ["A@Example.com", "a@example.com"] }).reportEmails).toEqual(["a@example.com"]);
  });
});
