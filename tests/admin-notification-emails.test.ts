import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { createTestDb } from "@/lib/db";
import { AdminNotificationEmailService, MAX_NOTIFICATION_EMAILS, defaultNotificationEmail, parseNotificationEmails } from "@/lib/services/admin-notification-emails";

let db: Database.Database;
beforeEach(() => { db = createTestDb(); });
afterEach(() => db.close());

const user = (role: "ADMIN" | "PICKER", email: string, active = 1) =>
  Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash,active) VALUES(?,?,?,?,?,?)").run("משתמש", email, "0500000000", role, "x", active).lastInsertRowid);

describe("כתובות דוא״ל של מנהלים להתראות", () => {
  it("לפני שמירה ראשונה הרשימה היא תיבת המערכת", () => {
    expect(new AdminNotificationEmailService(db).list()).toEqual([defaultNotificationEmail()]);
  });

  it("מנקה, מאחדת כפילויות ושומרת", () => {
    const admin = user("ADMIN", "admin@example.com");
    const service = new AdminNotificationEmailService(db);
    expect(service.save(admin, [" A@Example.com ", "", "a@example.com", "b@example.org"])).toEqual(["a@example.com", "b@example.org"]);
    expect(service.list()).toEqual(["a@example.com", "b@example.org"]);
    expect((db.prepare("SELECT COUNT(*) n FROM audit_events WHERE entity_type='SETTINGS'").get() as { n: number }).n).toBe(1);
  });

  it("רשימה ריקה נשמרת כריקה ולא חוזרת לברירת המחדל", () => {
    const admin = user("ADMIN", "admin@example.com");
    const service = new AdminNotificationEmailService(db);
    service.save(admin, ["", "  "]);
    expect(service.list()).toEqual([]);
  });

  it("דוחה כתובת לא תקינה ויותר מדי כתובות", () => {
    expect(() => parseNotificationEmails(["ok@example.com", "not-an-email"])).toThrow("not-an-email");
    expect(() => parseNotificationEmails(Array.from({ length: MAX_NOTIFICATION_EMAILS + 1 }, (_, i) => `a${i}@example.com`))).toThrow();
  });

  it("רק מנהל פעיל יכול לשמור", () => {
    const picker = user("PICKER", "p@example.com");
    const inactive = user("ADMIN", "old@example.com", 0);
    const service = new AdminNotificationEmailService(db);
    expect(() => service.save(picker, ["x@example.com"])).toThrow("אין הרשאה");
    expect(() => service.save(inactive, ["x@example.com"])).toThrow("אין הרשאה");
    expect(service.list()).toEqual([defaultNotificationEmail()]);
  });
});
