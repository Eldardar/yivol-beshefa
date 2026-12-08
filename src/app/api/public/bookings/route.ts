import { NextResponse } from "next/server";
import { db } from "@/lib/server";
import { hashToken } from "@/lib/security";
import { isSameSite, requestBodyIssue, requestUrl, trustedClientIp } from "@/lib/http";
import { appLink, siteOrigin } from "@/lib/hosts";
import { jerusalemDate } from "@/lib/dates";
import { bookingRequestSchema, type BookingErrorKey } from "@/lib/guest-bookings";
import { BookingUnavailableError, GuestBookingService, bookingSummary } from "@/lib/services/guest-bookings";
import { pushToUsers } from "@/lib/push";
import { sendBookingReceivedEmail, sendNewBookingAdminEmail } from "@/lib/booking-emails";
import { AdminNotificationEmailService } from "@/lib/services/admin-notification-emails";

export const runtime = "nodejs";
const MAX_BODY = 8_192;

// Guest booking from the public site's hospitality pages. JSON in, JSON out. Served on both hostnames
// (see SHARED_PREFIXES in src/lib/hosts.ts). Payment is not taken yet: bookings start as PENDING.
export async function POST(req: Request) {
  if (!isSameSite(req, [siteOrigin()])) return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  if (requestBodyIssue(req, MAX_BODY, ["application/json"])) return NextResponse.json({ ok: false, error: "body" }, { status: 413 });

  let raw: Record<string, unknown>;
  try { raw = await req.json() as Record<string, unknown>; } catch { return NextResponse.json({ ok: false, error: "body" }, { status: 400 }); }
  if (!raw || typeof raw !== "object") return NextResponse.json({ ok: false, error: "body" }, { status: 400 });

  // Honeypot: real people never fill the hidden field. Pretend success so bots learn nothing.
  const { website, ...fields } = raw;
  if (String(website ?? "").trim() !== "") return NextResponse.json({ ok: true, id: 0 });

  const parsed = bookingRequestSchema.safeParse(fields);
  if (!parsed.success) {
    const errors: Record<string, BookingErrorKey> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "form");
      errors[field] ??= (["option", "dates", "guests", "name", "email", "phone", "tooLong", "consent"].includes(issue.message) ? issue.message : field === "checkIn" || field === "checkOut" ? "dates" : "tooLong") as BookingErrorKey;
    }
    return NextResponse.json({ ok: false, error: "invalid", fields: errors }, { status: 422 });
  }

  const database = db();
  const ip = trustedClientIp(req);
  let result: ReturnType<GuestBookingService["create"]>;
  try {
    result = new GuestBookingService(database).create(parsed.data, jerusalemDate(), ip ? hashToken(`guest-booking:${ip}`) : null);
  } catch (error) {
    // Domain rule failures (dates taken, month closed, too many guests) carry a guest-facing message.
    if (error instanceof BookingUnavailableError) return NextResponse.json({ ok: false, error: "unavailable", message: error.message }, { status: 409 });
    console.error("שמירת הזמנת אירוח נכשלה", error);
    return NextResponse.json({ ok: false, error: "server" }, { status: 500 });
  }
  if (!result) return NextResponse.json({ ok: false, error: "rate" }, { status: 429 });

  const { booking, recipients } = result;
  // The admin notification list (set on the account page) hears about every booking; admins who opted in are
  // added, without sending anyone two copies.
  const adminEmails = [...new Set([...new AdminNotificationEmailService(database).list(), ...recipients.filter(a => a.emailAlerts).map(a => a.email.trim().toLowerCase())])];
  const manageUrl = (() => { const link = appLink(`/admin/bookings#booking-${booking.id}`); return link.startsWith("/") ? requestUrl(link, req).toString() : link; })();
  // Notify after the booking is stored; a failed email or push never fails the booking.
  await Promise.allSettled([
    sendBookingReceivedEmail(booking),
    pushToUsers(database, recipients.filter(a => a.push).map(a => ({ userId: a.id, title: "הזמנת אירוח חדשה", body: bookingSummary(booking), url: "/admin/bookings" }))),
    ...adminEmails.map(email => sendNewBookingAdminEmail(email, booking, manageUrl)),
  ]).then(results => results.forEach(r => { if (r.status === "rejected") console.error("שליחת התראה על הזמנת אירוח נכשלה", r.reason); }));

  return NextResponse.json({ ok: true, id: booking.id });
}
