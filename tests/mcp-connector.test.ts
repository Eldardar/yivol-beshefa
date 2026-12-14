import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type Database from "better-sqlite3";
import { createTestDb } from "@/lib/db";
import { allowedRedirectUri, OAuthError, OAuthService } from "@/lib/services/oauth";
import { handleMcpMessage } from "@/lib/mcp/server";
import { listTools } from "@/lib/mcp/tools";
import type { SessionUser } from "@/lib/services/auth";

const CALLBACK = "https://claude.ai/api/mcp/auth_callback";
const VERIFIER = "a".repeat(20) + "-verifier-" + "b".repeat(20);
const CHALLENGE = createHash("sha256").update(VERIFIER).digest("base64url");

let db: Database.Database;
let adminId: number;
let pickerId: number;
const sessionUser = (id: number, role: "ADMIN" | "PICKER"): SessionUser => ({ id, email: `${id}@example.com`, name: "x", role, mustChangePassword: false });

beforeEach(() => {
  db = createTestDb();
  adminId = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("מנהלת", "admin@example.com", "0500000000", "ADMIN", "h1").lastInsertRowid);
  pickerId = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash,national_id,bank_account_number) VALUES(?,?,?,?,?,?,?)").run("קוטף", "picker@example.com", "0500000001", "PICKER", "h2", "123456789", "998877").lastInsertRowid);
});
afterEach(() => db.close());

function authorizeParams(clientId: string, extra: Record<string, string> = {}) {
  return new URLSearchParams({ client_id: clientId, redirect_uri: CALLBACK, response_type: "code", code_challenge: CHALLENGE, code_challenge_method: "S256", state: "st", ...extra });
}
function connect(service = new OAuthService(db)) {
  const client = service.register({ client_name: "Claude", redirect_uris: [CALLBACK] });
  const code = service.issueCode(sessionUser(adminId, "ADMIN"), service.parseAuthorize(authorizeParams(client.id)));
  const tokens = service.exchangeCode(new URLSearchParams({ code, code_verifier: VERIFIER, client_id: client.id, redirect_uri: CALLBACK }));
  return { client, tokens };
}

describe("OAuth למחבר הניהול", () => {
  it("מקבל כתובות חזרה רק של Claude (ו-localhost ב-http)", () => {
    expect(allowedRedirectUri(CALLBACK)).toBe(true);
    expect(allowedRedirectUri("https://claude.com/api/mcp/auth_callback")).toBe(true);
    expect(allowedRedirectUri("http://localhost:6274/oauth/callback")).toBe(true);
    expect(allowedRedirectUri("https://evil.example/cb")).toBe(false);
    expect(allowedRedirectUri("https://claude.ai.evil.example/cb")).toBe(false);
    expect(allowedRedirectUri("http://claude.ai/cb")).toBe(false);
    expect(() => new OAuthService(db).register({ redirect_uris: ["https://evil.example/cb"] })).toThrow(OAuthError);
    expect(() => new OAuthService(db).register({ redirect_uris: [CALLBACK], token_endpoint_auth_method: "client_secret_basic" })).toThrow(OAuthError);
  });

  it("קוד חד-פעמי עם PKCE מנפיק אסימון של המנהל; שומר רק גיבובים ורושם ביומן", () => {
    const service = new OAuthService(db);
    const { tokens } = connect(service);
    expect(service.authenticate(tokens.access_token)?.id).toBe(adminId);
    const stored = db.prepare("SELECT token_hash FROM oauth_tokens").all() as Array<{ token_hash: string }>;
    expect(stored.map(r => r.token_hash)).not.toContain(tokens.access_token);
    expect(db.prepare("SELECT action FROM audit_events WHERE actor_id=?").get(adminId)).toEqual({ action: "CONNECTOR_AUTHORIZE" });
  });

  it("דוחה קוד שנוצל, מאמת שגוי, כתובת חזרה אחרת ובקשה ללא S256", () => {
    const service = new OAuthService(db);
    const client = service.register({ redirect_uris: [CALLBACK] });
    const admin = sessionUser(adminId, "ADMIN");
    const code = service.issueCode(admin, service.parseAuthorize(authorizeParams(client.id)));
    expect(() => service.exchangeCode(new URLSearchParams({ code, code_verifier: "x".repeat(43) }))).toThrow("PKCE");
    // A failed attempt burns the code too.
    expect(() => service.exchangeCode(new URLSearchParams({ code, code_verifier: VERIFIER }))).toThrow("הקוד אינו תקין");
    const second = service.issueCode(admin, service.parseAuthorize(authorizeParams(client.id)));
    expect(() => service.exchangeCode(new URLSearchParams({ code: second, code_verifier: VERIFIER, redirect_uri: "https://claude.com/other" }))).toThrow("כתובת החזרה");
    expect(() => service.parseAuthorize(authorizeParams(client.id, { code_challenge_method: "plain" }))).toThrow("PKCE");
    expect(() => service.parseAuthorize(authorizeParams(client.id, { redirect_uri: "https://claude.com/api/mcp/auth_callback" }))).toThrow("כתובת החזרה");
    expect(() => service.parseAuthorize(authorizeParams(client.id, { scope: "admin:write" }))).toThrow("הרשאה");
  });

  it("רק מנהל יכול לאשר", () => {
    const service = new OAuthService(db);
    const client = service.register({ redirect_uris: [CALLBACK] });
    expect(() => service.issueCode(sessionUser(pickerId, "PICKER"), service.parseAuthorize(authorizeParams(client.id)))).toThrow("רק מנהלים");
  });

  it("אסימון רענון מתחלף בכל שימוש", () => {
    const service = new OAuthService(db);
    const { tokens } = connect(service);
    const next = service.refresh(new URLSearchParams({ refresh_token: tokens.refresh_token }));
    expect(service.authenticate(next.access_token)?.id).toBe(adminId);
    expect(() => service.refresh(new URLSearchParams({ refresh_token: tokens.refresh_token }))).toThrow(OAuthError);
  });

  it("החלפת סיסמה, השבתה או הורדה מתפקיד מנהל מנתקות את המחבר", () => {
    const service = new OAuthService(db);
    let { tokens } = connect(service);
    db.prepare("UPDATE users SET password_hash='new' WHERE id=?").run(adminId);
    expect(service.authenticate(tokens.access_token)).toBeUndefined();
    expect(() => service.refresh(new URLSearchParams({ refresh_token: tokens.refresh_token }))).toThrow(OAuthError);

    ({ tokens } = connect(service));
    db.prepare("UPDATE users SET active=0 WHERE id=?").run(adminId);
    expect(service.authenticate(tokens.access_token)).toBeUndefined();
    expect(() => service.refresh(new URLSearchParams({ refresh_token: tokens.refresh_token }))).toThrow("אינו מנהל פעיל");
  });

  it("אסימון שפג תוקפו נדחה", () => {
    const service = new OAuthService(db);
    const { tokens } = connect(service);
    expect(service.authenticate(tokens.access_token, Date.now() + 2 * 60 * 60_000)).toBeUndefined();
  });
});

describe("שרת MCP לקריאה בלבד", () => {
  const ctx = () => ({ db, today: "2026-08-15" });
  const call = (name: string, args: unknown = {}) => handleMcpMessage({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, ctx()) as { result: { content: Array<{ text: string }>; isError: boolean } };
  const output = (name: string, args: unknown = {}) => { const r = call(name, args); expect(r.result.isError).toBe(false); return JSON.parse(r.result.content[0]!.text) as Record<string, unknown>; };

  function seed() {
    const farm = Number(db.prepare("INSERT INTO farms(name,contact_person,phone,address) VALUES(?,?,?,?)").run("משק כהן", "איש", "0500000003", "כתובת").lastInsertRowid);
    const field = Number(db.prepare("INSERT INTO plantation_fields(farm_id,fruit_type,fruit_subtype,name) VALUES(?,?,?,?)").run(farm, "תות", "סטרולסה", "חלקה 3").lastInsertRowid);
    db.prepare("INSERT INTO field_company_rates(field_id,unit,rate_nis) VALUES(?,?,?)").run(field, "DOLAV", 100);
    const shift = Number(db.prepare("INSERT INTO shifts(date,start_time,end_time,plantation_field_id,leader_id,notes,created_by,status) VALUES(?,?,?,?,?,?,?,?)").run("2026-08-10", "06:00", "12:00", field, adminId, "", adminId, "COMPLETED").lastInsertRowid);
    db.prepare("INSERT INTO shift_goals(shift_id,unit,goal,actual) VALUES(?,?,?,?)").run(shift, "DOLAV", 10, 12);
    db.prepare("INSERT INTO shift_pickers(shift_id,user_id) VALUES(?,?)").run(shift, pickerId);
    db.prepare("INSERT INTO expenses(source,created_by,invoice_date,supplier_name,amount_before_vat,vat,total_ils,pl_section) VALUES(?,?,?,?,?,?,?,?)").run("MANUAL", adminId, "2026-08-05", "דלק בע״מ", 200, 36, 236, "COST_OF_REVENUE");
    db.prepare("INSERT INTO users(name,email,phone,role,password_hash,active,signup_pending) VALUES(?,?,?,?,?,?,?)").run("חדש", "new@example.com", "0500000009", "PICKER", "h", 0, 1);
  }

  it("מצהיר על גרסת פרוטוקול נתמכת ועל כלים בלבד; התראות אינן מקבלות תשובה", () => {
    const init = handleMcpMessage({ jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } }, ctx()) as { result: { protocolVersion: string; capabilities: Record<string, unknown> } };
    expect(init.result.protocolVersion).toBe("2025-06-18");
    expect(Object.keys(init.result.capabilities)).toEqual(["tools"]);
    expect(handleMcpMessage({ jsonrpc: "2.0", method: "notifications/initialized" }, ctx())).toBeUndefined();
    expect(handleMcpMessage({ jsonrpc: "2.0", id: 2, method: "resources/list" }, ctx())).toMatchObject({ error: { code: -32601 } });
  });

  it("כל הכלים מסומנים לקריאה בלבד", () => {
    const tools = listTools();
    expect(tools.length).toBeGreaterThanOrEqual(9);
    for (const tool of tools) expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
  });

  it("כל כלי רץ גם על מסד ריק", () => {
    for (const tool of listTools()) expect(call(tool.name).result.isError).toBe(false);
  });

  it("מחזיר נתונים אמיתיים, בלי פרטי בנק או תעודת זהות", () => {
    seed();
    const pl = output("get_profit_and_loss", { view: "month", year: 2026, month: 8 });
    expect(pl.revenue).toBe(1200);
    const income = output("list_income", { view: "month", year: 2026, month: 8 });
    expect(income.total).toBe(1200);
    const expenses = output("list_expenses", { view: "custom", from: "2026-08-01", to: "2026-08-31" });
    expect(expenses).toMatchObject({ count: 1, totalBeforeVat: 200 });
    const shifts = output("list_shifts", { from: "2026-08-01", to: "2026-08-31" }) as { shifts: Array<{ pickers: string[]; goals: unknown[] }> };
    expect(shifts.shifts[0]).toMatchObject({ pickers: ["קוטף"], goals: [{ unit: "DOLAV", goal: 10, actual: 12 }] });
    expect(output("list_pending_signups")).toMatchObject({ signups: [{ name: "חדש", emailVerified: false }] });
    const overview = output("get_overview");
    expect(overview).toMatchObject({ pendingSignups: 1, activeWorkers: 1 });
    const workers = JSON.stringify(output("list_workers", { include_inactive: true }));
    expect(workers).toContain("קוטף");
    expect(workers).not.toContain("123456789");
    expect(workers).not.toContain("998877");
  });

  it("קלט שגוי מוחזר כשגיאת כלי; כלי לא קיים כשגיאת פרוטוקול", () => {
    expect(call("list_shifts", { from: "yesterday" }).result.isError).toBe(true);
    expect(call("list_workers", { drop: true }).result.isError).toBe(true);
    expect(handleMcpMessage({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "delete_everything" } }, ctx())).toMatchObject({ error: { code: -32602 } });
  });
});
