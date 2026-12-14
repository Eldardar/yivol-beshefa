import { requestUrl } from "@/lib/http";
import { MCP_SCOPE, OAuthError } from "@/lib/services/oauth";

// HTTP side of the admin connector's OAuth server: discovery documents and JSON responses.

export const MCP_PATH = "/api/mcp";

/** The platform's origin: the issuer and the MCP resource both live there. */
export function issuer(req: Request): string {
  return requestUrl("/", req).origin;
}

const noStore = { "Cache-Control": "no-store", "Content-Type": "application/json" } as const;

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...noStore, ...headers } });
}

export function oauthErrorResponse(error: unknown): Response {
  if (error instanceof OAuthError) return json({ error: error.code, error_description: error.message }, error.code === "invalid_client" ? 401 : 400);
  console.error("oauth", error);
  return json({ error: "server_error" }, 500);
}

/** RFC 8414 authorization server metadata. */
export function authorizationServerMetadata(req: Request) {
  const origin = issuer(req);
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/api/oauth/token`,
    registration_endpoint: `${origin}/api/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: [MCP_SCOPE],
  };
}

/** RFC 9728 protected resource metadata for the MCP endpoint. */
export function protectedResourceMetadata(req: Request) {
  const origin = issuer(req);
  return {
    resource: `${origin}${MCP_PATH}`,
    authorization_servers: [origin],
    scopes_supported: [MCP_SCOPE],
    bearer_methods_supported: ["header"],
    resource_name: "יבול בשפע · ניהול",
  };
}

export function resourceMetadataUrl(req: Request): string {
  return `${issuer(req)}/.well-known/oauth-protected-resource${MCP_PATH}`;
}

/** Form body of a token or registration request, size-capped. */
export async function readBody(req: Request, maxBytes: number): Promise<string> {
  const text = await req.text();
  if (Buffer.byteLength(text) > maxBytes) throw new OAuthError("invalid_request", "בקשה גדולה מדי");
  return text;
}
