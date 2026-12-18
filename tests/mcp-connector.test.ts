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
    expect(() => service.parseAuthorize(authorizeParams(client.id, { scope: "admin:delete" }))).toThrow("הרשאה");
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

  it("אסימונים מהתקופה של קריאה בלבד (admin:read) נדחים, כדי שהמנהל יאשר שוב", () => {
    const service = new OAuthService(db);
    const { tokens } = connect(service);
    db.prepare("UPDATE oauth_tokens SET scope='admin:read'").run();
    expect(service.authenticate(tokens.access_token)).toBeUndefined();
    expect(() => service.refresh(new URLSearchParams({ refresh_token: tokens.refresh_token }))).toThrow(OAuthError);
  });

  it("אסימון שפג תוקפו נדחה", () => {
    const service = new OAuthService(db);
    const { tokens } = connect(service);
    expect(service.authenticate(tokens.access_token, Date.now() + 2 * 60 * 60_000)).toBeUndefined();
  });
});

describe("שרת MCP", () => {
  const ctx = () => ({ db, today: "2026-08-15", actorId: adminId });
  const call = async (name: string, args: unknown = {}) => await handleMcpMessage({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, ctx()) as { result: { content: Array<{ text: string }>; isError: boolean } };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- tool outputs are checked by value in each test
  const output = async (name: string, args: unknown = {}) => { const r = await call(name, args); if (r.result.isError) throw new Error(r.result.content[0]!.text); return JSON.parse(r.result.content[0]!.text) as Record<string, any>; };
  const refusal = async (name: string, args: unknown) => { const r = await call(name, args); expect(r.result.isError).toBe(true); return r.result.content[0]!.text; };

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

  it("מצהיר על גרסת פרוטוקול נתמכת ועל כלים בלבד; התראות אינן מקבלות תשובה", async () => {
    const init = await handleMcpMessage({ jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } }, ctx()) as { result: { protocolVersion: string; capabilities: Record<string, unknown> } };
    expect(init.result.protocolVersion).toBe("2025-06-18");
    expect(Object.keys(init.result.capabilities)).toEqual(["tools"]);
    expect(await handleMcpMessage({ jsonrpc: "2.0", method: "notifications/initialized" }, ctx())).toBeUndefined();
    expect(await handleMcpMessage({ jsonrpc: "2.0", id: 2, method: "resources/list" }, ctx())).toMatchObject({ error: { code: -32601 } });
  });

  it("כלי קריאה מסומנים לקריאה בלבד; כלי כתיבה רק מוסיפים ומעדכנים, ואף כלי אינו הרסני", () => {
    const tools = listTools();
    for (const tool of tools) {
      expect(tool.annotations.destructiveHint).toBe(false);
      expect(tool.name).not.toMatch(/delete|remove|archive|cancel|publish/);
      if (tool.annotations.readOnlyHint) expect(tool.name).toMatch(/^(get|list)_/);
      else expect(tool.name).toMatch(/^(create|update)_/);
    }
    expect(tools.filter(t => !t.annotations.readOnlyHint).map(t => t.name).sort()).toEqual(
      ["create_expense", "create_farm", "create_plantation_field", "create_shift", "create_vehicle", "create_worker", "update_expense", "update_farm", "update_plantation_field", "update_shift", "update_vehicle", "update_worker"]
    );
  });

  it("כל כלי קריאה רץ גם על מסד ריק", async () => {
    for (const tool of listTools().filter(t => t.annotations.readOnlyHint)) expect((await call(tool.name)).result.isError).toBe(false);
  });

  it("מחזיר נתונים אמיתיים, בלי פרטי בנק או תעודת זהות", async () => {
    seed();
    const pl = await output("get_profit_and_loss", { view: "month", year: 2026, month: 8 });
    expect(pl.revenue).toBe(1200);
    const income = await output("list_income", { view: "month", year: 2026, month: 8 });
    expect(income.total).toBe(1200);
    const expenses = await output("list_expenses", { view: "custom", from: "2026-08-01", to: "2026-08-31" });
    expect(expenses).toMatchObject({ count: 1, totalBeforeVat: 200 });
    const shifts = await output("list_shifts", { from: "2026-08-01", to: "2026-08-31" });
    expect(shifts.shifts[0]).toMatchObject({ pickers: ["קוטף"], pickerIds: [pickerId], goals: [{ unit: "DOLAV", goal: 10, actual: 12 }] });
    expect(await output("list_pending_signups")).toMatchObject({ signups: [{ name: "חדש", emailVerified: false }] });
    const overview = await output("get_overview");
    expect(overview).toMatchObject({ pendingSignups: 1, activeWorkers: 1 });
    const workers = JSON.stringify(await output("list_workers", { include_inactive: true }));
    expect(workers).toContain("קוטף");
    expect(workers).not.toContain("123456789");
    expect(workers).not.toContain("998877");
  });

  it("קלט שגוי מוחזר כשגיאת כלי; כלי לא קיים כשגיאת פרוטוקול", async () => {
    expect((await call("list_shifts", { from: "yesterday" })).result.isError).toBe(true);
    expect((await call("list_workers", { drop: true })).result.isError).toBe(true);
    expect(await handleMcpMessage({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "delete_everything" } }, ctx())).toMatchObject({ error: { code: -32602 } });
  });

  const audits = (entity: string) => db.prepare("SELECT action,actor_id actorId,entity_id entityId FROM audit_events WHERE entity_type=? ORDER BY id").all(entity);

  it("מוסיף ומעדכן חקלאי, חלקה ורכב; עדכון משנה רק את השדות שנשלחו ונרשם ביומן בשם המנהל", async () => {
    const { farmId } = await output("create_farm", { name: "משק לוי", contact_person: "רון", phone: "0501111111", address: "מושב" });
    await output("update_farm", { farm_id: farmId, phone: "0502222222" });
    expect(db.prepare("SELECT name,phone,address FROM farms WHERE id=?").get(farmId)).toEqual({ name: "משק לוי", phone: "0502222222", address: "מושב" });
    expect(audits("FARM")).toEqual([{ action: "CREATE", actorId: adminId, entityId: farmId }, { action: "UPDATE", actorId: adminId, entityId: farmId }]);

    const { fieldId } = await output("create_plantation_field", { farm_id: farmId, name: "חלקה 1", fruit_type: "תות", fruit_subtype: "מלבינה", company_rates: [{ unit: "DOLAV", rate_nis: 90 }] });
    await output("update_plantation_field", { field_id: fieldId, name: "חלקה א" });
    expect(db.prepare("SELECT name,fruit_type FROM plantation_fields WHERE id=?").get(fieldId)).toEqual({ name: "חלקה א", fruit_type: "תות" });
    expect(db.prepare("SELECT unit,rate_nis FROM field_company_rates WHERE field_id=?").all(fieldId)).toEqual([{ unit: "DOLAV", rate_nis: 90 }]);

    const { vehicleId } = await output("create_vehicle", { number: "12-345-67", name: "טרנזיט" });
    await output("update_vehicle", { vehicle_id: vehicleId, fuel_consumption: 9 });
    expect(db.prepare("SELECT number,fuel_consumption FROM vehicles WHERE id=?").get(vehicleId)).toEqual({ number: "12-345-67", fuel_consumption: 9 });

    const resources = await output("list_resources");
    expect(resources.farms[0]).toMatchObject({ id: farmId, fields: [{ id: fieldId, companyRates: [{ unit: "DOLAV", rateNis: 90 }] }] });
    expect(resources.vehicles).toMatchObject([{ id: vehicleId }]);
  });

  it("מוסיף ומעדכן קוטף בלי להחזיר סיסמה או תעודת זהות", async () => {
    const created = await output("create_worker", { name: "דנה", email: "Dana@Example.com", phone: "0503333333", national_id: "000000018" });
    expect(JSON.stringify(created)).not.toMatch(/password|000000018/i);
    await output("update_worker", { worker_id: created.workerId, phone: "0504444444" });
    expect(db.prepare("SELECT email,phone,national_id,role,must_change_password FROM users WHERE id=?").get(created.workerId))
      .toEqual({ email: "dana@example.com", phone: "0504444444", national_id: "000000018", role: "PICKER", must_change_password: 1 });
    expect(await refusal("create_worker", { name: "כפול", email: "dana@example.com", phone: "1", national_id: "000000026" })).toContain("כבר קיימים");
    // Admin accounts aren't editable from the connector.
    expect(await refusal("update_worker", { worker_id: adminId, name: "x" })).toContain("לא נמצא");
  });

  it("יוצר משמרת כטיוטה ומעדכן אותה; עדכון יעדים שומר את התוצאה שכבר נרשמה", async () => {
    const farm = Number(db.prepare("INSERT INTO farms(name,contact_person,phone,address) VALUES(?,?,?,?)").run("משק", "א", "1", "כ").lastInsertRowid);
    const field = Number(db.prepare("INSERT INTO plantation_fields(farm_id,fruit_type,fruit_subtype,name) VALUES(?,?,?,?)").run(farm, "תות", "ז", "ח").lastInsertRowid);
    const created = await output("create_shift", { date: "2026-08-01", start_time: "06:00", end_time: "12:00", plantation_field_id: field, picker_ids: [pickerId], leader_id: pickerId, goals: [{ unit: "DOLAV", goal: 10, actual: 8 }] });
    expect(created).toMatchObject({ status: "DRAFT" });
    expect(db.prepare("SELECT status,leader_id FROM shifts WHERE id=?").get(created.shiftId)).toEqual({ status: "DRAFT", leader_id: pickerId });
    await output("update_shift", { shift_id: created.shiftId, end_time: "13:00", goals: [{ unit: "DOLAV", goal: 12 }, { unit: "KG", goal: 5 }] });
    expect(db.prepare("SELECT start_time,end_time,leader_id FROM shifts WHERE id=?").get(created.shiftId)).toEqual({ start_time: "06:00", end_time: "13:00", leader_id: pickerId });
    expect(db.prepare("SELECT unit,goal,actual FROM shift_goals WHERE shift_id=? ORDER BY id").all(created.shiftId)).toEqual([{ unit: "DOLAV", goal: 12, actual: 8 }, { unit: "KG", goal: 5, actual: null }]);
    const multi = await output("create_shift", { dates: ["2026-07-01", "2026-07-02"], start_time: "06:00", end_time: "12:00", plantation_field_id: field, goals: [{ unit: "KG", goal: 1 }] });
    expect(multi.shiftIds).toHaveLength(2);
    expect(await refusal("create_shift", { date: "2026-07-03", start_time: "06:00", end_time: "12:00", plantation_field_id: field, picker_ids: [], leader_id: pickerId, goals: [{ unit: "KG", goal: 1 }] })).toContain("המוביל");
  });

  it("מוסיף ומעדכן הוצאה; עדכון שומר שדות שלא נשלחו", async () => {
    const { expenseId } = await output("create_expense", { invoice_date: "2026-08-03", supplier_name: "ספק", amount_before_vat: 100, pl_section: "ADMIN" });
    await output("update_expense", { expense_id: expenseId, amount_before_vat: 150 });
    expect(db.prepare("SELECT supplier_name,amount_before_vat,pl_section,tax_year,source FROM expenses WHERE id=?").get(expenseId))
      .toEqual({ supplier_name: "ספק", amount_before_vat: 150, pl_section: "ADMIN", tax_year: 2026, source: "MANUAL" });
    expect(await refusal("update_expense", { expense_id: expenseId, pl_section: "NOPE" })).toBeTruthy();
    expect(await refusal("update_expense", { expense_id: 999, supplier_name: "x" })).toContain("לא נמצא");
  });

  it("כתיבה נדחית אם מי שאישר את המחבר כבר אינו מנהל פעיל", async () => {
    db.prepare("UPDATE users SET active=0 WHERE id=?").run(adminId);
    expect(await refusal("create_vehicle", { number: "1", name: "x" })).toContain("אין הרשאה");
    expect(db.prepare("SELECT COUNT(*) n FROM vehicles").get()).toEqual({ n: 0 });
  });
});
