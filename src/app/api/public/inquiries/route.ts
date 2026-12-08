import { NextResponse } from "next/server";
import { db } from "@/lib/server";
import { hashToken } from "@/lib/security";
import { isSameSite, requestBodyIssue, requestUrl, trustedClientIp } from "@/lib/http";
import { appLink, isSitePath, siteLink, siteOrigin } from "@/lib/hosts";
import { inquiryErrors, inquiryFromForm, inquirySchema, isInquiryKind } from "@/lib/site-inquiries";
import { SiteInquiryService } from "@/lib/services/site-inquiries";
import { AdminNotificationEmailService } from "@/lib/services/admin-notification-emails";
import { sendNewInquiryAdminEmail } from "@/lib/inquiry-emails";

export const runtime = "nodejs";
const MAX_BODY = 16_384;

// Public website forms (join, farmer, contact). Served on both hostnames (see SHARED_PREFIXES in src/lib/hosts.ts).
// Answers JSON to the enhanced form, or redirects back to the page when JavaScript is off.
export async function POST(req: Request) {
  const wantsJson = (req.headers.get("accept") ?? "").includes("application/json");
  const reply = (status: number, body: Record<string, unknown>, back?: { path: string; query: string }) => {
    if (wantsJson || !back) return NextResponse.json(body, { status });
    const target = new URL(siteLink(back.path), req.url);
    target.search = back.query;
    target.hash = "form";
    return NextResponse.redirect(target, 303);
  };

  if (!isSameSite(req, [siteOrigin()])) return reply(403, { ok: false, error: "forbidden" });
  if (requestBodyIssue(req, MAX_BODY, ["application/x-www-form-urlencoded", "multipart/form-data"])) return reply(413, { ok: false, error: "body" });

  let form: FormData;
  try { form = await req.formData(); } catch { return reply(400, { ok: false, error: "body" }); }
  const rawReturn = String(form.get("return") ?? "/");
  const path = rawReturn.startsWith("/") && isSitePath(rawReturn.split(/[?#]/)[0]!) ? rawReturn.split(/[?#]/)[0]! : "/";
  const kind = form.get("kind");
  const sentQuery = `sent=${isInquiryKind(kind) ? kind : "contact"}`;

  // Honeypot: real people never fill the hidden field. Pretend success so bots learn nothing.
  if (String(form.get("website") ?? "").trim() !== "") return reply(200, { ok: true }, { path, query: sentQuery });

  const parsed = inquirySchema.safeParse(inquiryFromForm(form));
  if (!parsed.success) return reply(422, { ok: false, error: "invalid", fields: inquiryErrors(parsed.error) }, { path, query: "error=invalid" });

  const ip = trustedClientIp(req);
  const database = db();
  try {
    const stored = new SiteInquiryService(database).create(parsed.data, ip ? hashToken(`site-inquiry:${ip}`) : null);
    if (!stored) return reply(429, { ok: false, error: "rate" }, { path, query: "error=rate" });
  } catch (error) {
    console.error("שמירת פנייה מהאתר נכשלה", error);
    return reply(500, { ok: false, error: "server" }, { path, query: "error=server" });
  }

  // Email the admin notification list after the inquiry is stored; a failed email never fails the submission.
  const manageUrl = (() => { const link = appLink("/admin/inquiries"); return link.startsWith("/") ? requestUrl(link, req).toString() : link; })();
  await Promise.allSettled(new AdminNotificationEmailService(database).list().map(email => sendNewInquiryAdminEmail(email, parsed.data, manageUrl)))
    .then(results => results.forEach(r => { if (r.status === "rejected") console.error("שליחת התראה על פנייה מהאתר נכשלה", r.reason); }));
  return reply(200, { ok: true }, { path, query: sentQuery });
}
