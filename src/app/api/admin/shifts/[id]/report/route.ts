import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server";
import { AuthService } from "@/lib/services/auth";
import { requestBodyIssue } from "@/lib/http";
import { unitSchema } from "@/lib/schemas";
import { renderShiftReportPdf, shiftReportData } from "@/lib/shift-report";

export const runtime = "nodejs";
const noStoreHeaders = { "Cache-Control": "private, no-store" };
const idSchema = z.coerce.number().int().positive();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "שעה אינה תקינה");
// התוצאה עדיין בעריכה בטופס: שדה ריק או חלקי נספר כ-0 בתצוגה המקדימה
const bodySchema = z.object({
  csrf: z.string(),
  actualStartTime: time,
  actualEndTime: time,
  notes: z.string().max(2000).default(""),
  results: z.array(z.object({ unit: unitSchema, result: z.union([z.literal(""), z.coerce.number().finite().nonnegative().max(1_000_000)]) })).max(20),
});

// תצוגה מקדימה של דוח הסיכום לחקלאי, מהערכים שבטופס סיום המשמרת (לפני שנשמרו)
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const token = (await cookies()).get("yivol_session")?.value ?? "";
  const database = db();
  const auth = new AuthService(database);
  const user = auth.authenticate(token);
  if (!user || user.role !== "ADMIN" || user.mustChangePassword) return NextResponse.json({ error: "אין הרשאה" }, { status: 403, headers: noStoreHeaders });
  const bodyIssue = requestBodyIssue(req, 16_384, ["application/json"]);
  if (bodyIssue) return NextResponse.json({ error: bodyIssue.message }, { status: bodyIssue.status, headers: noStoreHeaders });
  try {
    const shiftId = idSchema.parse((await params).id);
    const body = bodySchema.parse(await req.json());
    auth.assertCsrf(token, body.csrf);
    const data = shiftReportData(database, shiftId, {
      actualStartTime: body.actualStartTime,
      actualEndTime: body.actualEndTime,
      notes: body.notes,
      results: body.results.map(r => ({ unit: r.unit, result: r.result === "" ? 0 : r.result })),
    });
    const pdf = await renderShiftReportPdf(data);
    return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", ...noStoreHeaders } });
  } catch (error) {
    const message = error instanceof z.ZodError ? (error.issues[0]?.message ?? "קלט אינו תקין") : error instanceof Error ? error.message : "לא ניתן להפיק את הדוח";
    return NextResponse.json({ error: message }, { status: 400, headers: noStoreHeaders });
  }
}
