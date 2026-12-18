import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server";
import { AuthService } from "@/lib/services/auth";
import { ExpenseCategoryService } from "@/lib/services/expense-categories";
import { requestBodyIssue } from "@/lib/http";

export const runtime = "nodejs";
const noStoreHeaders = { "Cache-Control": "no-store" };

// POST { name } — הוספה; DELETE { id } — מחיקה
async function handle(req: Request, run: (service: ExpenseCategoryService, actorId: number, body: Record<string, unknown>) => unknown) {
  const jar = await cookies();
  const token = jar.get("yivol_session")?.value ?? "";
  const database = db();
  const auth = new AuthService(database);
  const user = auth.authenticate(token);
  if (!user || user.role !== "ADMIN" || user.mustChangePassword) return NextResponse.json({ error: "אין הרשאה" }, { status: 403, headers: noStoreHeaders });
  try {
    const issue = requestBodyIssue(req, 4_096, ["application/json"]);
    if (issue) throw new Error(issue.message);
    const body = await req.json() as Record<string, unknown>;
    auth.assertCsrf(token, String(body.csrf ?? ""));
    const result = run(new ExpenseCategoryService(database), user.id, body);
    return NextResponse.json({ ok: true, ...(typeof result === "number" ? { id: result } : {}) }, { headers: noStoreHeaders });
  } catch (error) {
    const message = error instanceof z.ZodError ? "קלט אינו תקין" : error instanceof Error ? error.message : "הפעולה נכשלה";
    return NextResponse.json({ error: message }, { status: 400, headers: noStoreHeaders });
  }
}

export function POST(req: Request) {
  return handle(req, (service, actorId, body) => service.add(actorId, body.name));
}

export function DELETE(req: Request) {
  return handle(req, (service, actorId, body) => service.remove(actorId, z.coerce.number().int().positive().parse(body.id)));
}
