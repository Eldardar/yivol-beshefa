import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { createTestDb } from "@/lib/db";
import { setFarmStatus } from "@/lib/services/farm-status";
import { farmStatus } from "@/lib/farm-status";

let db: Database.Database;
beforeEach(() => { db = createTestDb(); });
afterEach(() => db.close());

function setup() {
  const admin = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("מנהל", "admin@example.com", "0500000000", "ADMIN", "x").lastInsertRowid);
  const picker = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("קוטף", "p@example.com", "0500000001", "PICKER", "x").lastInsertRowid);
  const farm = Number(db.prepare("INSERT INTO farms(name,contact_person,phone,address) VALUES(?,?,?,?)").run("משק", "איש", "0500000003", "כתובת").lastInsertRowid);
  return { admin, picker, farm };
}
const row = (id: number) => db.prepare("SELECT active,farm_category FROM farms WHERE id=?").get(id) as { active: number; farm_category: string };

describe("מצב חקלאי", () => {
  it("חקלאים קיימים שומרים על מצבם", () => {
    const x = setup();
    const old = Number(db.prepare("INSERT INTO farms(name,contact_person,phone,address,active) VALUES(?,?,?,?,0)").run("ישן", "איש", "0500000004", "כתובת").lastInsertRowid);
    expect(farmStatus(row(x.farm))).toBe("ACTIVE");
    expect(farmStatus(row(old))).toBe("INACTIVE");
  });
  it("עונתי נשאר זמין, לא פעיל מעביר לארכיון ושחזור מחזיר לעונתי", () => {
    const x = setup();
    setFarmStatus(db, x.admin, x.farm, "SEASONAL");
    expect(row(x.farm)).toEqual({ active: 1, farm_category: "SEASONAL" });
    setFarmStatus(db, x.admin, x.farm, "INACTIVE");
    expect(farmStatus(row(x.farm))).toBe("INACTIVE");
    setFarmStatus(db, x.admin, x.farm, "SEASONAL");
    expect(farmStatus(row(x.farm))).toBe("SEASONAL");
    setFarmStatus(db, x.admin, x.farm, "ACTIVE");
    expect(row(x.farm)).toEqual({ active: 1, farm_category: "REGULAR" });
  });
  it("רק מנהל יכול לשנות מצב", () => {
    const x = setup();
    expect(() => setFarmStatus(db, x.picker, x.farm, "SEASONAL")).toThrow("אין הרשאה");
  });
});
