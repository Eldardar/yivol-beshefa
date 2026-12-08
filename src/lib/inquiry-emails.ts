import "server-only";
import { siteContent } from "@/content/site";
import { escapeHtml } from "@/lib/http";
import type { Inquiry } from "@/lib/site-inquiries";
import { asHtml, asText, send } from "@/lib/booking-emails";

const KIND_LABELS = { join: "הצטרפות לקהילה", farmer: "פניית חקלאי", contact: "יצירת קשר" } as const;

/** Tells an admin inbox about a new website form submission. `manageUrl` is an absolute link to the inquiries page. */
export async function sendNewInquiryAdminEmail(to: string, inquiry: Inquiry, manageUrl: string): Promise<void> {
  const f = siteContent("he").forms.fields;
  const rows: Array<[string, string]> = [["סוג", KIND_LABELS[inquiry.kind]]];
  if (inquiry.kind === "contact") rows.push([f.topic, f.topics[inquiry.topic]]);
  rows.push(["שם", inquiry.name], ["דוא״ל", inquiry.email]);
  if (inquiry.phone) rows.push(["טלפון", inquiry.phone]);
  if (inquiry.kind === "join") {
    if (inquiry.community) rows.push([f.community, inquiry.community === "any" ? f.communityAny : siteContent("he").communities.find(c => c.slug === inquiry.community)?.name ?? inquiry.community]);
    if (inquiry.start) rows.push([f.start, inquiry.start]);
    if (inquiry.duration) rows.push([f.duration, f.durations[inquiry.duration]]);
  } else if (inquiry.kind === "farmer") {
    if (inquiry.farm) rows.push([f.farm, inquiry.farm]);
    if (inquiry.location) rows.push([f.location, inquiry.location]);
    if (inquiry.crops) rows.push([f.crops, inquiry.crops]);
    if (inquiry.needs.length) rows.push([f.needs, inquiry.needs.map(n => f.needOptions[n]).join(", ")]);
  }
  const message = inquiry.message ? `\n\nהודעה:\n${inquiry.message}` : "";
  const messageHtml = inquiry.message ? `<p style="white-space:pre-wrap">${escapeHtml(inquiry.message)}</p>` : "";
  await send(to, `פנייה חדשה מהאתר: ${KIND_LABELS[inquiry.kind]} — ${inquiry.name}`,
    `התקבלה פנייה חדשה מהאתר.\n\n${asText(rows)}${message}\n\nלכל הפניות:\n${manageUrl}`,
    `<p>התקבלה פנייה חדשה מהאתר.</p>${asHtml(rows)}${messageHtml}<p><a href="${escapeHtml(manageUrl)}" style="display:inline-block;padding:10px 18px;background:#1f3a2d;color:#fff;border-radius:999px;text-decoration:none">לכל הפניות</a></p>`);
}
