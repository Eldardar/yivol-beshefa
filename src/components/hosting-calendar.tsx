"use client";
import Link from "next/link";
import { useState } from "react";
import { Modal } from "./modal";
import { formatHebrewDate } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import { BOOKING_STATUS_LABELS } from "@/lib/guest-bookings";
import type { GuestBooking } from "@/lib/services/guest-bookings";

const WEEKDAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
const WEEKDAYS_SHORT = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];

export type HostingVillage = { key: string; name: string };
/** A month's bookings, keyed by village (`String(villageId)`, or `name:<village>` when the village was deleted). */
export type HostingBooking = GuestBooking & { villageKey: string };

/**
 * Month calendar of guest bookings. Each day shows, per offered village, how many active bookings sleep there
 * that night; clicking a day opens the bookings themselves, plus guests who leave that morning.
 */
export function HostingCalendar({ label, days, leading, today, villages, bookings }: { label: string; days: string[]; leading: number; today: string; villages: HostingVillage[]; bookings: HostingBooking[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const staying = (date: string) => bookings.filter(b => b.checkIn <= date && b.checkOut > date);

  return (
    <>
      <div className="calendar calendar--full" role="grid" aria-label={`הזמנות אירוח ב${label}`}>
        {WEEKDAYS.map((weekday, i) => (
          <div className="calendar-head" key={weekday} role="columnheader" aria-label={weekday}>
            <span className="calendar-head-long">{weekday}</span>
            <span className="calendar-head-short" aria-hidden="true">{WEEKDAYS_SHORT[i]}</span>
          </div>
        ))}
        {Array.from({ length: leading }, (_, i) => <div className="calendar-pad" key={`pad-${i}`} aria-hidden="true" />)}
        {days.map(date => {
          const night = staying(date);
          return (
            <div
              key={date}
              role="gridcell"
              tabIndex={0}
              className={`calendar-day calendar-day--creatable hosting-day${date === today ? " calendar-day--today" : ""}`}
              aria-label={`${formatHebrewDate(date)} · ${night.length} הזמנות · לחיצה לפרטים`}
              onClick={() => setOpen(date)}
              onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(date); } }}
            >
              <span className="calendar-day-number">{Number(date.slice(8, 10))}</span>
              <ul className="hosting-day-list">
                {villages.map(v => {
                  const n = night.filter(b => b.villageKey === v.key).length;
                  return <li key={v.key} className={n ? "has-bookings" : undefined}><span className="hosting-village">{v.name}</span><strong>{n}</strong></li>;
                })}
              </ul>
            </div>
          );
        })}
      </div>
      {open && <DayBookings date={open} villages={villages} staying={staying(open)} leaving={bookings.filter(b => b.checkOut === open)} onClose={() => setOpen(null)} />}
    </>
  );
}

function DayBookings({ date, villages, staying, leaving, onClose }: { date: string; villages: HostingVillage[]; staying: HostingBooking[]; leaving: HostingBooking[]; onClose: () => void }) {
  const guests = staying.reduce((n, b) => n + b.guests, 0);
  return (
    <Modal title={`אירוח · ${formatHebrewDate(date)}`} onClose={onClose} wide>
      <div className="stack">
        {staying.length === 0 ? <p className="muted">אין הזמנות ללילה הזה.</p> : (
          <>
            <p className="muted">{staying.length} הזמנות · {guests} אורחים ישנים בלילה הזה</p>
            {villages.filter(v => staying.some(b => b.villageKey === v.key)).map(v => (
              <section key={v.key} className="stack hosting-modal-village">
                <h3>{v.name}</h3>
                {staying.filter(b => b.villageKey === v.key).map(b => <BookingRow key={b.id} booking={b} date={date} />)}
              </section>
            ))}
          </>
        )}
        {leaving.length > 0 && (
          <section className="stack hosting-modal-village">
            <h3>עוזבים בבוקר</h3>
            {leaving.map(b => <BookingRow key={b.id} booking={b} date={date} />)}
          </section>
        )}
      </div>
    </Modal>
  );
}

function BookingRow({ booking: b, date }: { booking: HostingBooking; date: string }) {
  return (
    <article className="hosting-booking">
      <div className="booking-card-head">
        <strong>{b.name}</strong>
        <span className="hosting-booking-tags">
          {b.checkIn === date && <span className="tag">מגיעים היום</span>}
          <span className={`tag booking-status booking-status--${b.status.toLowerCase()}`}>{BOOKING_STATUS_LABELS[b.status]}</span>
        </span>
      </div>
      <p>{b.optionName} · {formatHebrewDate(b.checkIn)} – {formatHebrewDate(b.checkOut)} · {b.nights} לילות · {b.guests} אורחים · {formatMoney(b.total)}</p>
      <p className="muted"><a href={`tel:${b.phone}`} dir="ltr">{b.phone}</a> · <a href={`mailto:${b.email}`} dir="ltr">{b.email}</a></p>
      {b.notes && <p className="muted" style={{ whiteSpace: "pre-wrap" }}>{b.notes}</p>}
      <Link href={`/admin/bookings#booking-${b.id}`}>לניהול ההזמנה</Link>
    </article>
  );
}
