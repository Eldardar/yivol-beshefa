import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type Database from "better-sqlite3";
import { createTestDb } from "@/lib/db";
import { AuthService } from "@/lib/services/auth";
import { hashPassword } from "@/lib/security";
import { isLegacyHost, safeNextPath } from "@/lib/domain-move";

let db: Database.Database;
beforeEach(async () => {
  db = createTestDb();
  db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES('עובד','w@example.com','050','PICKER',?)").run(await hashPassword("Worker!Pass123"));
});
afterEach(() => { db.close(); vi.unstubAllEnvs(); vi.useRealTimers(); });

describe("מעבר דומיין", () => {
  it("מעביר התחברות פעם אחת בלבד, עם אותו מועד תפוגה", async () => {
    const auth = new AuthService(db);
    const session = await auth.login("w@example.com", "Worker!Pass123");
    const handoff = auth.createHandoff(session.token)!;
    expect(handoff).toBeTruthy();
    const moved = auth.redeemHandoff(handoff)!;
    expect(auth.authenticate(moved.token)?.email).toBe("w@example.com");
    expect(moved.expires).toBe(session.expires);
    expect(() => auth.assertCsrf(moved.token, moved.csrf)).not.toThrow();
    expect(auth.redeemHandoff(handoff)).toBeUndefined();
  });

  it("דוחה סשן לא תקף ואסימון שפג", async () => {
    const auth = new AuthService(db);
    expect(auth.createHandoff("bogus")).toBeUndefined();
    expect(auth.createHandoff(undefined)).toBeUndefined();
    const session = await auth.login("w@example.com", "Worker!Pass123");
    const handoff = auth.createHandoff(session.token)!;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 61_000);
    expect(auth.redeemHandoff(handoff)).toBeUndefined();
  });

  it("מזהה רק את הדומיינים הישנים ומגביל את יעד ההפניה לנתיב פנימי", () => {
    vi.stubEnv("PUBLIC_ORIGIN", "https://app.example.com");
    vi.stubEnv("LEGACY_HOSTS", "old.example.com, www.old.example.com");
    expect(isLegacyHost("old.example.com")).toBe(true);
    expect(isLegacyHost("app.example.com")).toBe(false);
    expect(isLegacyHost("other.com")).toBe(false);
    expect(safeNextPath("/housing?x=1")).toBe("/housing?x=1");
    expect(safeNextPath("//evil.com")).toBe("/");
    expect(safeNextPath("https://evil.com")).toBe("/");
    expect(safeNextPath("/\\evil.com")).toBe("/");
  });

  it("treats the public site's domain as old for platform pages once the hostname split is on", () => {
    vi.stubEnv("PUBLIC_ORIGIN", "");
    vi.stubEnv("LEGACY_HOSTS", "");
    vi.stubEnv("APP_ORIGIN", "https://app.example.com");
    vi.stubEnv("SITE_ORIGIN", "");
    expect(isLegacyHost("example.com")).toBe(false);
    vi.stubEnv("SITE_ORIGIN", "https://example.com");
    expect(isLegacyHost("example.com")).toBe(true);
    expect(isLegacyHost("app.example.com")).toBe(false);
  });
});
