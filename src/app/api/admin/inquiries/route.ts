import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server";
import { AuthService } from "@/lib/services/auth";
import { SiteInquiryService } from "@/lib/services/site-inquiries";
import { requestBodyIssue } from "@/lib/http";

export const runtime = "nodejs";
const noStoreHeaders = { "Cache-Control": "no-store" };
const bodySchema = z.object({ csrf: z.string(), id: z.number().int().positive(), handled: z.boolean() });

/** Marks a website inquiry as handled (or open again). Admins only. */
export async function POST(req: Request) {
  const token = (await cookies()).get("yivol_session")?.value ?? "";
  const database = db();
  const auth = new AuthService(database);
  const user = auth.authenticate(token);
  if (!user || user.role !== "ADMIN" || user.mustChangePassword) return NextResponse.json({ error: "אין הרשאה" }, { status: 403, headers: noStoreHeaders });

  try {
    const issue = requestBodyIssue(req, 1_024, ["application/json"]);
    if (issue) throw new Error(issue.message);
    const body = bodySchema.parse(await req.json());
    auth.assertCsrf(token, body.csrf);
    new SiteInquiryService(database).setHandled(body.id, body.handled);
    return NextResponse.json({ ok: true }, { headers: noStoreHeaders });
  } catch (error) {
    const message = error instanceof z.ZodError ? "קלט אינו תקין" : error instanceof Error ? error.message : "העדכון נכשל";
    return NextResponse.json({ error: message }, { status: 400, headers: noStoreHeaders });
  }
}
