import type Database from "better-sqlite3";
import { z } from "zod";

const KEY = "admin_notification_emails";
const DEFAULT_SYSTEM_EMAIL = "yevul.beshefa@gmail.com";
/** Most addresses the list may hold. */
export const MAX_NOTIFICATION_EMAILS = 20;

const emailSchema = z.string().trim().toLowerCase().max(254).email();

/** The inbox used until an admin saves a list: BOOKINGS_EMAIL, or the company's default address. */
export function defaultNotificationEmail(): string {
  return (process.env.BOOKINGS_EMAIL?.trim() || DEFAULT_SYSTEM_EMAIL).toLowerCase();
}

/**
 * Cleans a submitted list: trims, lowercases, drops blanks and duplicates.
 * Throws a Hebrew message naming the first invalid address.
 */
export function parseNotificationEmails(values: unknown[]): string[] {
  const emails: string[] = [];
  for (const raw of values) {
    const text = String(raw ?? "").trim();
    if (!text) continue;
    const parsed = emailSchema.safeParse(text);
    if (!parsed.success) throw new Error(`כתובת דוא״ל לא תקינה: ${text.slice(0, 100)}`);
    if (!emails.includes(parsed.data)) emails.push(parsed.data);
  }
  if (emails.length > MAX_NOTIFICATION_EMAILS) throw new Error(`ניתן לשמור עד ${MAX_NOTIFICATION_EMAILS} כתובות`);
  return emails;
}

// The email addresses that receive admin notifications and updates (new guest bookings, website inquiries).
// Separate from users' own logins: an address here needs no account in the app.
export class AdminNotificationEmailService {
  constructor(private readonly db: Database.Database) {}

  /** The saved list; before anyone saved one, the default system inbox. May be empty if admins cleared it. */
  list(): string[] {
    const row = this.db.prepare("SELECT value FROM app_settings WHERE key=?").get(KEY) as { value: string } | undefined;
    if (!row) return [defaultNotificationEmail()];
    try {
      const value = JSON.parse(row.value) as unknown;
      return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
    } catch {
      return [];
    }
  }

  save(actorId: number, values: unknown[]): string[] {
    const actor = this.db.prepare("SELECT role,active FROM users WHERE id=?").get(actorId) as { role: string; active: number } | undefined;
    if (actor?.role !== "ADMIN" || actor.active !== 1) throw new Error("אין הרשאה");
    const emails = parseNotificationEmails(values);
    this.db.transaction(() => {
      this.db.prepare("INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP").run(KEY, JSON.stringify(emails));
      this.db.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES(?,?,?,?,?)").run(actorId, "UPDATE", "SETTINGS", 0, JSON.stringify({ key: KEY, count: emails.length }));
    })();
    return emails;
  }
}
