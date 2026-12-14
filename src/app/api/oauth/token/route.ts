import { db } from "@/lib/server";
import { OAuthError, OAuthService } from "@/lib/services/oauth";
import { json, oauthErrorResponse, readBody } from "@/lib/oauth-http";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const type = (req.headers.get("content-type") ?? "").split(";", 1)[0]!.trim().toLowerCase();
    if (type !== "application/x-www-form-urlencoded") throw new OAuthError("invalid_request", "נדרש application/x-www-form-urlencoded");
    const params = new URLSearchParams(await readBody(req, 8_192)), service = new OAuthService(db());
    const grant = params.get("grant_type");
    if (grant === "authorization_code") return json(service.exchangeCode(params));
    if (grant === "refresh_token") return json(service.refresh(params));
    return json({ error: "unsupported_grant_type" }, 400);
  } catch (error) { return oauthErrorResponse(error); }
}
