import { createHash, timingSafeEqual } from "node:crypto";
import type Database from "better-sqlite3";
import { createSessionToken, hashToken } from "@/lib/security";
import type { SessionUser } from "@/lib/services/auth";

// OAuth 2.1 server for the admin MCP connector (src/app/api/mcp). Public clients only (no client secret), PKCE S256 required.
// Only admins can authorize, and every request re-checks that the user is still an active admin.

// read, add and update. It was "admin:read" when the connector was read-only: tokens of that scope no
// longer work, so an admin who approved read-only access must approve the wider access again.
export const MCP_SCOPE = "admin:write";
export const ACCESS_TOKEN_SECONDS = 60 * 60;
const REFRESH_TOKEN_MS = 30 * 24 * 60 * 60_000, CODE_MS = 5 * 60_000;
const MAX_CLIENTS = 500, MAX_REDIRECT_URIS = 5, MAX_NAME = 100;
/** Where connectors may send the user back to. Claude's callback lives on these; MCP_REDIRECT_HOSTS adds more (comma-separated). */
const DEFAULT_REDIRECT_HOSTS = ["claude.ai", "claude.com"];

export class OAuthError extends Error {
  constructor(readonly code: "invalid_request" | "invalid_client" | "invalid_grant" | "unsupported_grant_type" | "invalid_redirect_uri" | "invalid_client_metadata" | "access_denied", message: string) { super(message); this.name = "OAuthError"; }
}

export type OAuthClient = { id: string; name: string; redirectUris: string[] };
export type AuthorizeRequest = { client: OAuthClient; redirectUri: string; state: string | null; codeChallenge: string; scope: string };
export type TokenResponse = { access_token: string; token_type: "Bearer"; expires_in: number; refresh_token: string; scope: string };

function redirectHosts(): string[] {
  const extra = (process.env.MCP_REDIRECT_HOSTS ?? "").split(",").map(h => h.trim().toLowerCase()).filter(Boolean);
  return [...DEFAULT_REDIRECT_HOSTS, ...extra];
}

/** https on an allowed host (or a subdomain of one); plain http only on loopback, for local testing. */
export function allowedRedirectUri(value: string): boolean {
  let url: URL;
  try { url = new URL(value); } catch { return false; }
  if (url.hash || url.username || url.password) return false;
  if (url.protocol === "http:") return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:") return false;
  return redirectHosts().some(host => url.hostname === host || url.hostname.endsWith(`.${host}`));
}

const s256 = (verifier: string) => createHash("sha256").update(verifier, "ascii").digest("base64url");
function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export class OAuthService {
  constructor(private readonly db: Database.Database) {}

  /** RFC 7591 dynamic client registration. */
  register(input: unknown): OAuthClient {
    const body = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
    const uris = body.redirect_uris;
    if (!Array.isArray(uris) || uris.length < 1 || uris.length > MAX_REDIRECT_URIS || !uris.every(u => typeof u === "string" && u.length <= 500)) throw new OAuthError("invalid_redirect_uri", "redirect_uris חסר או אינו תקין");
    if (!uris.every(u => allowedRedirectUri(u as string))) throw new OAuthError("invalid_redirect_uri", "כתובת החזרה אינה מורשית");
    const auth = body.token_endpoint_auth_method;
    if (auth !== undefined && auth !== "none") throw new OAuthError("invalid_client_metadata", "נתמכים רק לקוחות ציבוריים (token_endpoint_auth_method=none)");
    const rawName = typeof body.client_name === "string" ? body.client_name.trim() : "";
    const name = (rawName || "מחבר ללא שם").slice(0, MAX_NAME);
    const count = (this.db.prepare("SELECT COUNT(*) n FROM oauth_clients").get() as { n: number }).n;
    if (count >= MAX_CLIENTS) {
      // Registrations that never got a token are dropped first.
      this.db.prepare("DELETE FROM oauth_clients WHERE id IN (SELECT c.id FROM oauth_clients c WHERE NOT EXISTS (SELECT 1 FROM oauth_tokens t WHERE t.client_id=c.id) ORDER BY c.created_at LIMIT 50)").run();
      if ((this.db.prepare("SELECT COUNT(*) n FROM oauth_clients").get() as { n: number }).n >= MAX_CLIENTS) throw new OAuthError("invalid_client_metadata", "יותר מדי לקוחות רשומים");
    }
    const id = `ybc_${createSessionToken()}`;
    this.db.prepare("INSERT INTO oauth_clients(id,name,redirect_uris) VALUES(?,?,?)").run(id, name, JSON.stringify(uris));
    return { id, name, redirectUris: uris as string[] };
  }

  client(id: string): OAuthClient | undefined {
    const row = this.db.prepare("SELECT id,name,redirect_uris FROM oauth_clients WHERE id=?").get(id) as { id: string; name: string; redirect_uris: string } | undefined;
    return row && { id: row.id, name: row.name, redirectUris: JSON.parse(row.redirect_uris) as string[] };
  }

  /** Validates an authorization request's parameters. The consent page shows any error itself and never redirects with it. */
  parseAuthorize(params: URLSearchParams): AuthorizeRequest {
    const client = this.client(params.get("client_id") ?? "");
    if (!client) throw new OAuthError("invalid_client", "המחבר אינו רשום");
    const redirectUri = params.get("redirect_uri") ?? (client.redirectUris.length === 1 ? client.redirectUris[0]! : "");
    if (!client.redirectUris.includes(redirectUri)) throw new OAuthError("invalid_redirect_uri", "כתובת החזרה אינה תואמת");
    if (params.get("response_type") !== "code") throw new OAuthError("invalid_request", "response_type חייב להיות code");
    const codeChallenge = params.get("code_challenge") ?? "";
    if (params.get("code_challenge_method") !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(codeChallenge)) throw new OAuthError("invalid_request", "נדרש PKCE עם S256");
    const requested = (params.get("scope") ?? "").split(" ").filter(Boolean);
    if (requested.some(s => s !== MCP_SCOPE)) throw new OAuthError("invalid_request", "הרשאה לא נתמכת");
    const state = params.get("state");
    return { client, redirectUri, state: state && state.length <= 1000 ? state : null, codeChallenge, scope: MCP_SCOPE };
  }

  /** Issues a one-time code once the admin approved. */
  issueCode(user: SessionUser, req: AuthorizeRequest): string {
    if (user.role !== "ADMIN") throw new OAuthError("access_denied", "רק מנהלים יכולים לחבר");
    const code = createSessionToken(), now = Date.now();
    this.db.transaction(() => {
      this.db.prepare("DELETE FROM oauth_codes WHERE expires_at<=?").run(new Date(now).toISOString());
      this.db.prepare("INSERT INTO oauth_codes(code_hash,client_id,user_id,redirect_uri,code_challenge,scope,expires_at) VALUES(?,?,?,?,?,?,?)")
        .run(hashToken(code), req.client.id, user.id, req.redirectUri, req.codeChallenge, req.scope, new Date(now + CODE_MS).toISOString());
      this.db.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES(?,?,?,?,?)")
        .run(user.id, "CONNECTOR_AUTHORIZE", "USER", user.id, JSON.stringify({ client: req.client.name, redirect: new URL(req.redirectUri).host }));
    }).immediate();
    return code;
  }

  exchangeCode(params: URLSearchParams): TokenResponse {
    const code = params.get("code") ?? "", verifier = params.get("code_verifier") ?? "", clientId = params.get("client_id") ?? "";
    if (!code || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) throw new OAuthError("invalid_request", "חסר code או code_verifier");
    // One use only, whether or not it succeeds: consumed in its own transaction, before any check can throw.
    const row = this.db.transaction(() => {
      const found = this.db.prepare("SELECT client_id,user_id,redirect_uri,code_challenge,scope FROM oauth_codes WHERE code_hash=? AND expires_at>?").get(hashToken(code), new Date().toISOString()) as { client_id: string; user_id: number; redirect_uri: string; code_challenge: string; scope: string } | undefined;
      this.db.prepare("DELETE FROM oauth_codes WHERE code_hash=?").run(hashToken(code));
      return found;
    }).immediate();
    if (!row) throw new OAuthError("invalid_grant", "הקוד אינו תקין או שפג תוקפו");
    return this.db.transaction(() => {
      if (clientId && clientId !== row.client_id) throw new OAuthError("invalid_grant", "הקוד שייך ללקוח אחר");
      const redirect = params.get("redirect_uri");
      if (redirect !== null && redirect !== row.redirect_uri) throw new OAuthError("invalid_grant", "כתובת החזרה אינה תואמת");
      if (!sameText(s256(verifier), row.code_challenge)) throw new OAuthError("invalid_grant", "אימות PKCE נכשל");
      if (!this.activeAdmin(row.user_id)) throw new OAuthError("invalid_grant", "המשתמש אינו מנהל פעיל");
      return this.issueTokens(row.client_id, row.user_id, row.scope);
    }).immediate();
  }

  /** Refresh tokens rotate: each one works once and is replaced. */
  refresh(params: URLSearchParams): TokenResponse {
    const token = params.get("refresh_token") ?? "", clientId = params.get("client_id") ?? "";
    if (!token) throw new OAuthError("invalid_request", "חסר refresh_token");
    return this.db.transaction(() => {
      const row = this.db.prepare("SELECT id,client_id,user_id,scope FROM oauth_tokens WHERE token_hash=? AND kind='REFRESH' AND expires_at>?").get(hashToken(token), new Date().toISOString()) as { id: number; client_id: string; user_id: number; scope: string } | undefined;
      if (!row || (clientId && clientId !== row.client_id) || row.scope !== MCP_SCOPE) throw new OAuthError("invalid_grant", "אסימון הרענון אינו תקין");
      this.db.prepare("DELETE FROM oauth_tokens WHERE id=?").run(row.id);
      if (!this.activeAdmin(row.user_id)) throw new OAuthError("invalid_grant", "המשתמש אינו מנהל פעיל");
      return this.issueTokens(row.client_id, row.user_id, row.scope);
    }).immediate();
  }

  /** The admin behind a bearer access token, or undefined if it's unknown, expired, or the user is no longer an active admin. */
  authenticate(accessToken: string | undefined, now = Date.now()): SessionUser | undefined {
    if (!accessToken) return undefined;
    const row = this.db.prepare(
      `SELECT u.id,u.email,u.name,u.role FROM oauth_tokens t JOIN users u ON u.id=t.user_id
       WHERE t.token_hash=? AND t.kind='ACCESS' AND t.expires_at>? AND t.scope=? AND u.active=1 AND u.role='ADMIN'`
    ).get(hashToken(accessToken), new Date(now).toISOString(), MCP_SCOPE) as { id: number; email: string; name: string; role: "ADMIN" } | undefined;
    return row && { ...row, mustChangePassword: false };
  }

  private activeAdmin(userId: number): boolean {
    return Boolean(this.db.prepare("SELECT 1 FROM users WHERE id=? AND active=1 AND role='ADMIN'").get(userId));
  }

  private issueTokens(clientId: string, userId: number, scope: string): TokenResponse {
    const now = Date.now(), access = createSessionToken(), refresh = createSessionToken();
    const insert = this.db.prepare("INSERT INTO oauth_tokens(token_hash,kind,client_id,user_id,scope,expires_at) VALUES(?,?,?,?,?,?)");
    this.db.prepare("DELETE FROM oauth_tokens WHERE expires_at<=?").run(new Date(now).toISOString());
    insert.run(hashToken(access), "ACCESS", clientId, userId, scope, new Date(now + ACCESS_TOKEN_SECONDS * 1000).toISOString());
    insert.run(hashToken(refresh), "REFRESH", clientId, userId, scope, new Date(now + REFRESH_TOKEN_MS).toISOString());
    return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TOKEN_SECONDS, refresh_token: refresh, scope };
  }
}
