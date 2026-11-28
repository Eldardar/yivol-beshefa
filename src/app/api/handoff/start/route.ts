import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { AuthService } from "@/lib/services/auth";
import { db } from "@/lib/server";
import { HANDOFF_NEXT_HEADER, canonicalOrigin, isLegacyHost, requestHost, safeNextPath } from "@/lib/domain-move";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };

// Runs on the old domain (the proxy rewrites logged-in page loads here): mint a one-time token and send the user to the new domain.
export async function GET(req: Request) {
  const next = safeNextPath(req.headers.get(HANDOFF_NEXT_HEADER));
  const origin = canonicalOrigin();
  if (!origin || !isLegacyHost(requestHost(req.headers))) return NextResponse.redirect(new URL(next, origin ?? req.url), { status: 302, headers: noStore });
  const handoff = new AuthService(db()).createHandoff((await cookies()).get("yivol_session")?.value);
  const target = new URL("/api/handoff/finish", origin);
  target.searchParams.set("next", next);
  if (handoff) target.searchParams.set("t", handoff);
  return NextResponse.redirect(target, { status: 302, headers: noStore });
}
