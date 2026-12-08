import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { createTestDb } from "@/lib/db";
import { AdminService } from "@/lib/services/admin";
import { workerStatus } from "@/lib/worker-status";

let db: Database.Database;
beforeEach(() => { db = createTestDb(); });
afterEach(() => db.close());

function setup() {
  const admin = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("מנהל", "admin@example.com", "0500000000", "ADMIN", "x").lastInsertRowid);
  const picker = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("קוטף", "p@example.com", "0500000001", "PICKER", "x").lastInsertRowid);
  return { admin, picker };
}
const row = (id: number) => db.prepare("SELECT active,worker_category,must_change_password FROM users WHERE id=?").get(id) as { active: number; worker_category: string; must_change_password: number };

describe("מצב עובד", () => {
  it("עובדים קיימים שומרים על מצבם: לא פעיל נשאר לא פעיל ופעיל נשאר פעיל", () => {
    const x = setup();
    const old = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash,active) VALUES(?,?,?,?,?,0)").run("ותיק", "old@example.com", "0500000009", "PICKER", "x").lastInsertRowid);
    expect(workerStatus(row(old))).toBe("INACTIVE");
    expect(workerStatus(row(x.picker))).toBe("ACTIVE");
  });
  it("עובד חדש פעיל כברירת מחדל", () => {
    const x = setup();
    expect(workerStatus(row(x.picker))).toBe("ACTIVE");
  });
  it("עונתי וחבר קהילה נשארים עם גישה לאפליקציה", () => {
    const x = setup();
    const service = new AdminService(db);
    service.setWorkerStatus(x.admin, x.picker, "SEASONAL");
    expect(row(x.picker)).toMatchObject({ active: 1, worker_category: "SEASONAL" });
    service.setWorkerStatus(x.admin, x.picker, "COMMUNITY");
    expect(workerStatus(row(x.picker))).toBe("COMMUNITY");
  });
  it("לא פעיל סוגר את האפליקציה ושחזור מחזיר לסוג שנבחר", () => {
    const x = setup();
    const service = new AdminService(db);
    service.setWorkerStatus(x.admin, x.picker, "SEASONAL");
    db.prepare("INSERT INTO sessions(user_id,token_hash,expires_at,csrf_hash) VALUES(?,?,?,?)").run(x.picker, "t", "2099-01-01", "c");
    service.setWorkerStatus(x.admin, x.picker, "INACTIVE");
    expect(workerStatus(row(x.picker))).toBe("INACTIVE");
    expect(db.prepare("SELECT count(*) n FROM sessions WHERE user_id=?").get(x.picker)).toEqual({ n: 0 });
    service.setWorkerStatus(x.admin, x.picker, "ACTIVE");
    expect(row(x.picker)).toEqual({ active: 1, worker_category: "REGULAR", must_change_password: 1 });
  });
  it("רק מנהל יכול לשנות מצב", () => {
    const x = setup();
    expect(() => new AdminService(db).setWorkerStatus(x.picker, x.picker, "COMMUNITY")).toThrow("אין הרשאה");
  });
});
