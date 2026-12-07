import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthService } from "@/lib/services/auth";
import { db } from "@/lib/server";
import { isSameSite, requestBodyIssue, requestUrl, trustedClientIp } from "@/lib/http";
import { forgotPasswordSchema } from "@/lib/schemas";
import { sendPasswordResetEmail } from "@/lib/email";

export const runtime = "nodejs";
const MAX_BODY = 8_192;

// Logs why each request did or didn't send an email, for diagnosing "I never got it". The address is masked;
// the visitor always gets the same answer, so nothing reveals whether an account exists.
const mask = (email: string) => email.replace(/^(.)[^@]*(@.*)$/, "$1***$2");

export async function POST(req: Request) {
  let who = "";
  try {
    if (!isSameSite(req)) throw new Error("cross-site request");
    if (requestBodyIssue(req, MAX_BODY, ["application/x-www-form-urlencoded", "multipart/form-data"])) throw new Error("bad request body");
    const form = await req.formData();
    const { email } = forgotPasswordSchema.parse({ email: String(form.get("email") ?? "") });
    who = mask(email);
    const result = await new AuthService(db()).requestPasswordReset(email, trustedClientIp(req));
    if (!result) {
      console.log(`[forgot-password] not sent to ${who}: no active account with this address`);
    } else {
      const resetUrl = requestUrl(`/reset-password?token=${encodeURIComponent(result.token)}`, req).toString();
      await sendPasswordResetEmail(email, resetUrl)
        .then(sent => console.log(sent ? `[forgot-password] sent to ${who}` : `[forgot-password] not sent to ${who}: no email service configured`))
        .catch(error => console.error(`[forgot-password] sending to ${who} failed`, error));
    }
  } catch (error) {
    // Same generic redirect below regardless of outcome, so as not to reveal whether the account exists.
    console.warn(`[forgot-password] not sent${who ? ` to ${who}` : ""}: ${error instanceof z.ZodError ? "invalid email address" : error instanceof Error ? error.message : "invalid input"}`);
  }
  return NextResponse.redirect(requestUrl("/forgot-password?sent=1", req), 303);
}
