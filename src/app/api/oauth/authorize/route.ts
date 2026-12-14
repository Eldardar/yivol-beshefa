import { cookies } from "next/headers";
import { db } from "@/lib/server";
import { escapeHtml, isSameSite, requestBodyIssue, requestUrl } from "@/lib/http";
import { AuthService } from "@/lib/services/auth";
import { OAuthService } from "@/lib/services/oauth";

export const runtime = "nodejs";

/**
 * The consent form's answer. Sends the browser back to the connector with a code (or access_denied).
 * The site's CSP allows form posts only to itself, and browsers apply that to the redirect after a post too,
 * so the hand-back is a small page that moves on by itself.
 */
export async function POST(req: Request) {
  if (!isSameSite(req) || requestBodyIssue(req, 16_384, ["application/x-www-form-urlencoded"])) return new Response("בקשה לא תקינה", { status: 400 });
  const form = await req.formData();
  const params = new URLSearchParams();
  for (const [key, value] of form) if (typeof value === "string") params.set(key, value);
  const token = (await cookies()).get("yivol_session")?.value ?? "";
  const auth = new AuthService(db());
  const user = auth.authenticate(token);
  try { auth.assertCsrf(token, params.get("csrf") ?? ""); } catch { return Response.redirect(requestUrl("/login", req), 303); }
  if (!user || user.role !== "ADMIN" || user.mustChangePassword) return Response.redirect(requestUrl("/login", req), 303);

  const service = new OAuthService(db());
  let request;
  try { request = service.parseAuthorize(params); } catch { return new Response("בקשת החיבור אינה תקינה", { status: 400 }); }

  const target = new URL(request.redirectUri);
  if (params.get("decision") === "approve") target.searchParams.set("code", service.issueCode(user, request));
  else target.searchParams.set("error", "access_denied");
  if (request.state !== null) target.searchParams.set("state", request.state);
  target.searchParams.set("iss", requestUrl("/", req).origin);

  const href = escapeHtml(target.href);
  return new Response(
    `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="refresh" content="0;url=${href}"><title>חוזרים ל-Claude</title></head><body><p>חוזרים אל ${escapeHtml(target.host)}…</p><p><a href="${href}">המשך</a></p></body></html>`,
    { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  );
}
