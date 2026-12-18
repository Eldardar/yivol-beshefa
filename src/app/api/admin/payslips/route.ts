import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server";
import { AuthService } from "@/lib/services/auth";
import { PayslipService, periodSchema } from "@/lib/services/payslips";
import { requestBodyIssue } from "@/lib/http";
import { jerusalemDate } from "@/lib/dates";

export const runtime = "nodejs";
const noStoreHeaders = { "Cache-Control": "no-store" };
const idSchema = z.coerce.number().int().positive();

// פעולות תלושי השכר (מנהל בלבד): פרטי מעסיק, שיעורים, הגדרות עובד/ת, נתוני חודש, הנפקה וביטול הנפקה.
export async function POST(req: Request) {
  const token = (await cookies()).get("yivol_session")?.value ?? "";
  const database = db();
  const auth = new AuthService(database);
  const user = auth.authenticate(token);
  if (!user || user.role !== "ADMIN" || user.mustChangePassword) return NextResponse.json({ error: "אין הרשאה" }, { status: 403, headers: noStoreHeaders });
  try {
    const issue = requestBodyIssue(req, 32_768, ["application/json"]);
    if (issue) throw new Error(issue.message);
    const body = await req.json() as Record<string, unknown>;
    auth.assertCsrf(token, String(body.csrf ?? ""));
    const service = new PayslipService(database);
    const today = jerusalemDate();
    switch (body.action) {
      case "employer": service.saveEmployer(user.id, body.employer); break;
      case "rates": service.saveRates(user.id, body.rates); break;
      case "worker": service.saveWorker(user.id, idSchema.parse(body.userId), body.settings); break;
      case "inputs": service.saveInputs(user.id, idSchema.parse(body.userId), periodSchema.parse(body.period), body.inputs); break;
      case "issue": {
        const period = periodSchema.parse(body.period);
        const ids = z.array(idSchema).min(1).max(500).parse(body.userIds);
        database.transaction(() => { for (const id of ids) service.issue(user.id, id, period, today); })();
        break;
      }
      case "unissue": service.unissue(user.id, idSchema.parse(body.userId), periodSchema.parse(body.period)); break;
      default: throw new Error("פעולה לא מוכרת");
    }
    return NextResponse.json({ ok: true }, { headers: noStoreHeaders });
  } catch (error) {
    const message = error instanceof z.ZodError ? (error.issues[0]?.message ?? "קלט אינו תקין") : error instanceof Error ? error.message : "הפעולה נכשלה";
    return NextResponse.json({ error: message }, { status: 400, headers: noStoreHeaders });
  }
}
