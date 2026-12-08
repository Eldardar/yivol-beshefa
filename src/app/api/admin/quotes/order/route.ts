import { NextResponse } from "next/server";
import { SiteContentService } from "@/lib/services/site-content";
import { requestBodyIssue } from "@/lib/http";
import { adminRequest, errorMessage, noStoreHeaders } from "@/app/api/store/products/request";

export const runtime = "nodejs";

// שמירת סדר התצוגה אחרי גרירה בדף ניהול התוכן
export async function PUT(req: Request) {
  const { database, auth, token, user } = await adminRequest();
  if (!user) return NextResponse.json({ error: "אין הרשאה" }, { status: 403, headers: noStoreHeaders });
  try {
    const issue = requestBodyIssue(req, 65_536, ["application/json"]);
    if (issue) throw new Error(issue.message);
    const body = await req.json() as Record<string, unknown>;
    auth.assertCsrf(token, String(body.csrf ?? ""));
    new SiteContentService(database).reorderQuotes(user.id, body.ids);
    return NextResponse.json({ ok: true }, { headers: noStoreHeaders });
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error, "שמירת הסדר נכשלה") }, { status: 400, headers: noStoreHeaders });
  }
}
