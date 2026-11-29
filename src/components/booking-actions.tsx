"use client";
import { ActionForm } from "@/components/action-form";
import type { BookingStatus } from "@/lib/guest-bookings";

/** Confirm / cancel buttons for a guest booking. Cancelling asks first, since it frees the dates and emails the guest. */
export function BookingActions({ csrf, bookingId, status, guestName }: { csrf: string; bookingId: number; status: BookingStatus; guestName: string }) {
  if (status === "CANCELLED") return null;
  return (
    <ActionForm className="booking-actions">
      <input type="hidden" name="csrf" value={csrf} />
      <input type="hidden" name="bookingId" value={bookingId} />
      {status === "PENDING" && <button className="btn btn-sm" name="action" value="bookingConfirm">אישור ההזמנה</button>}
      <button className="btn danger btn-sm" name="action" value="bookingCancel" onClick={e => { if (!window.confirm(`לבטל את ההזמנה של ${guestName}? התאריכים ישתחררו ותישלח לאורח/ת הודעה בדוא״ל.`)) e.preventDefault(); }}>ביטול ההזמנה</button>
    </ActionForm>
  );
}
