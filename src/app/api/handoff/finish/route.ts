import { NextResponse } from "next/server";
import { AuthService } from "@/lib/services/auth";
import { db } from "@/lib/server";
import { escapeHtml } from "@/lib/http";
import { MOVED_COOKIE, safeNextPath } from "@/lib/domain-move";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Runs on the new domain: turn the one-time token into a session here, mark the visitor as moved (for the
// "re-add to home screen" banner), then continue to the page they asked for.
// It answers with a page that refreshes instead of a redirect: the login cookies are SameSite=Strict, and a request
// at the end of a redirect chain that started on another site would not send them, so the first page would look logged out.
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const next = safeNextPath(params.get("next"));
  const session = new AuthService(db()).redeemHandoff(params.get("t") ?? undefined);
  const href = escapeHtml(next);
  const res = new NextResponse(
    `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="0;url=${href}"><title>יבול בשפע</title></head><body><p><a href="${href}">המשך</a></p></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } }
  );
  const secure = process.env.NODE_ENV === "production";
  if (session) {
    const maxAge = Math.max(0, Math.floor((Date.parse(session.expires) - Date.now()) / 1000));
    const cookie = { httpOnly: true, secure, sameSite: "strict" as const, path: "/", maxAge };
    res.cookies.set("yivol_session", session.token, cookie);
    res.cookies.set("yivol_csrf", session.csrf, cookie);
  }
  // Readable by the page so the banner can clear it when dismissed; it holds nothing sensitive.
  res.cookies.set(MOVED_COOKIE, "1", { httpOnly: false, secure, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 60 });
  return res;
}
