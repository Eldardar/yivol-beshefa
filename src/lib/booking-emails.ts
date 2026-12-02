import "server-only";
import { sendEmail } from "@/lib/email";
import { formatHebrewDate } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import { escapeHtml } from "@/lib/http";
import type { GuestBooking } from "@/lib/services/guest-bookings";

// Emails about guest bookings: the guest hears when the booking is received, confirmed or cancelled;
// admins who opted in hear about every new booking, with a link to manage it.

function details(b: GuestBooking): Array<[string, string]> {
  const free = b.nights - b.paidNights;
  return [
    ["מספר הזמנה", String(b.id)],
    ["מקום", `${b.optionName}, ${b.villageName}`],
    ["הגעה", formatHebrewDate(b.checkIn)],
    ["עזיבה", formatHebrewDate(b.checkOut)],
    ["לילות", free > 0 ? `${b.nights} (מהם ${free} חינם)` : String(b.nights)],
    ["אורחים", String(b.guests)],
    ["מחיר לאדם ללילה", formatMoney(b.pricePerPerson)],
    ["סה״כ", formatMoney(b.total)],
  ];
}

const asText = (rows: Array<[string, string]>) => rows.map(([k, v]) => `${k}: ${v}`).join("\n");
const asHtml = (rows: Array<[string, string]>) =>
  `<table cellpadding="4" style="border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="font-weight:600;padding-inline-end:16px">${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`).join("")}</table>`;
const wrap = (body: string) => `<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6">${body}</div>`;

const DEFAULT_SYSTEM_EMAIL = "yevul.beshefa@gmail.com";

/** The system inbox that receives every new booking (BOOKINGS_EMAIL overrides it). */
export function systemBookingEmail(): string {
  return (process.env.BOOKINGS_EMAIL?.trim() || DEFAULT_SYSTEM_EMAIL).toLowerCase();
}

async function send(to: string, subject: string, text: string, html: string): Promise<void> {
  const sent = await sendEmail({ to, subject, text, html: wrap(html) });
  if (!sent) console.log(`[dev] לא הוגדר שירות דוא״ל; הודעה ל-${to}: ${subject}\n${text}`);
}

export async function sendBookingReceivedEmail(b: GuestBooking): Promise<void> {
  const rows = details(b);
  await send(b.email, `קיבלנו את ההזמנה שלך (${b.id}) — יבול בשפע`,
    `שלום ${b.name},\n\nתודה! קיבלנו את ההזמנה שלך והתאריכים שמורים עבורך.\nההזמנה ממתינה לתשלום, ונחזור אליך בהקדם עם פרטי התשלום.\n\n${asText(rows)}\n\nלשאלות אפשר להשיב למייל הזה.`,
    `<p>שלום ${escapeHtml(b.name)},</p><p>תודה! קיבלנו את ההזמנה שלך והתאריכים שמורים עבורך.<br>ההזמנה <strong>ממתינה לתשלום</strong>, ונחזור אליך בהקדם עם פרטי התשלום.</p>${asHtml(rows)}<p>לשאלות אפשר להשיב למייל הזה.</p>`);
}

export async function sendBookingStatusEmail(b: GuestBooking): Promise<void> {
  if (b.status === "PENDING") return;
  const rows = details(b);
  const confirmed = b.status === "CONFIRMED";
  const subject = confirmed ? `ההזמנה שלך אושרה (${b.id}) — יבול בשפע` : `ההזמנה שלך בוטלה (${b.id}) — יבול בשפע`;
  const line = confirmed ? "ההזמנה שלך אושרה. מחכים לראות אותך!" : "ההזמנה שלך בוטלה והתאריכים שוחררו. אם זו טעות, השיבו למייל הזה ונשמח לעזור.";
  await send(b.email, subject, `שלום ${b.name},\n\n${line}\n\n${asText(rows)}`, `<p>שלום ${escapeHtml(b.name)},</p><p>${escapeHtml(line)}</p>${asHtml(rows)}`);
}

/** `manageUrl` is an absolute link to the booking in the admin panel. */
export async function sendNewBookingAdminEmail(to: string, b: GuestBooking, manageUrl: string): Promise<void> {
  const rows: Array<[string, string]> = [["שם", b.name], ["דוא״ל", b.email], ["טלפון", b.phone], ...details(b), ...(b.notes ? [["הערות", b.notes] as [string, string]] : [])];
  await send(to, `הזמנת אירוח חדשה: ${b.villageName}, ${formatHebrewDate(b.checkIn)} (${b.id})`,
    `התקבלה הזמנת אירוח חדשה וממתינה לתשלום.\n\n${asText(rows)}\n\nלאישור או ביטול ההזמנה:\n${manageUrl}`,
    `<p>התקבלה הזמנת אירוח חדשה וממתינה לתשלום.</p>${asHtml(rows)}<p><a href="${escapeHtml(manageUrl)}" style="display:inline-block;padding:10px 18px;background:#1f3a2d;color:#fff;border-radius:999px;text-decoration:none">לאישור או ביטול ההזמנה</a></p>`);
}
