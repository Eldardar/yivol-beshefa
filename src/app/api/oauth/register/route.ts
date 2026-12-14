import { db } from "@/lib/server";
import { OAuthService } from "@/lib/services/oauth";
import { json, oauthErrorResponse, readBody } from "@/lib/oauth-http";

export const runtime = "nodejs";

/** RFC 7591 dynamic client registration; only Claude's callback hosts are accepted as redirect URIs. */
export async function POST(req: Request) {
  try {
    let body: unknown;
    try { body = JSON.parse(await readBody(req, 8_192)); } catch (error) { if (error instanceof SyntaxError) return json({ error: "invalid_client_metadata", error_description: "גוף JSON אינו תקין" }, 400); throw error; }
    const client = new OAuthService(db()).register(body);
    return json({ client_id: client.id, client_name: client.name, redirect_uris: client.redirectUris, token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] }, 201);
  } catch (error) { return oauthErrorResponse(error); }
}
