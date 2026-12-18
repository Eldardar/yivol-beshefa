import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server";
import { AuthService } from "@/lib/services/auth";
import { PayslipService, periodSchema } from "@/lib/services/payslips";
import { renderPayslipsPdf } from "@/lib/payslip-pdf";
import { jerusalemDate } from "@/lib/dates";

export const runtime = "nodejs";

// ?period=YYYY-MM&user=ID — תלוש של עובד/ת (שהונפק, או טיוטה); בלי user — כל התלושים שהונפקו בחודש בקובץ אחד.
export async function GET(req: Request) {
  const token = (await cookies()).get("yivol_session")?.value ?? "";
  const database = db();
  const user = new AuthService(database).authenticate(token);
  if (!user || user.role !== "ADMIN" || user.mustChangePassword) return NextResponse.json({ error: "אין הרשאה" }, { status: 403 });
  const params = new URL(req.url).searchParams;
  try {
    const period = periodSchema.parse(params.get("period"));
    const service = new PayslipService(database);
    const userParam = params.get("user");
    const documents = userParam ? [service.document(z.coerce.number().int().positive().parse(userParam), period, jerusalemDate())] : service.issuedDocuments(period);
    if (!documents.length) return NextResponse.json({ error: "לא הונפקו תלושים לחודש הזה" }, { status: 404 });
    const pdf = await renderPayslipsPdf(documents);
    const label = `${period.slice(5, 7)}-${period.slice(0, 4)}`;
    const name = userParam ? `תלוש שכר ${documents[0]!.employee.name} ${label}${documents[0]!.issuedAt ? "" : " טיוטה"}.pdf` : `תלושי שכר ${label}.pdf`;
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${params.has("download") ? "attachment" : "inline"}; filename="payslip-${label}.pdf"; filename*=UTF-8''${encodeURIComponent(name)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    const message = error instanceof z.ZodError ? (error.issues[0]?.message ?? "קלט אינו תקין") : error instanceof Error ? error.message : "לא ניתן להפיק את התלוש";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
