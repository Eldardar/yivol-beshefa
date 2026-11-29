"use client";
import { useId, useMemo, useState } from "react";
import { siteContent } from "@/content/site";
import { MAX_BOOKING_NIGHTS, addDays, bookingTotal, bookingWindow, monthOf, nightBookable, nightCount, paidNights, type BookingErrorKey } from "@/lib/guest-bookings";
import { Arrow } from "./marks";

export type BookingOptionView = { id: number; maxPeople: number; pricePerPerson: number; secondNightFree: boolean; openMonths: number[] };

// Content is imported here, not passed as props: its text helpers are functions, which can't cross the server/client boundary.
const content = siteContent("he");
const labels = content.bookingPage;
const fieldLabels = content.forms.fields;
const optionalLabel = content.forms.optional;
type Status = { state: "idle" | "sending" } | { state: "error"; message: string } | { state: "done"; id: number; email: string };

const ENDPOINT = "/api/public/bookings";
const money = new Intl.NumberFormat("he-IL", { style: "currency", currency: "ILS", minimumFractionDigits: 0, maximumFractionDigits: 2 });
const monthTitle = new Intl.DateTimeFormat("he-IL", { month: "long", year: "numeric", timeZone: "UTC" });
const monthShort = new Intl.DateTimeFormat("he-IL", { month: "short", timeZone: "UTC" });
const dayTitle = new Intl.DateTimeFormat("he-IL", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "long", timeZone: "UTC" });
const asDate = (iso: string) => new Date(`${iso}T12:00:00Z`);
const monthKey = (iso: string) => iso.slice(0, 7);
const firstOfMonth = (key: string) => `${key}-01`;
const shiftMonth = (key: string, delta: number) => {
  const [y, m] = key.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
};

/** Date-range calendar plus guest details. Nights the option can't take are disabled; check-out may be any day after check-in whose nights in between are all free. */
export function BookingForm({ option, today, fullNights }: { option: BookingOptionView; today: string; fullNights: string[] }) {
  const id = useId();
  const rules = useMemo(() => ({ today, openMonths: new Set(option.openMonths), fullNights: new Set(fullNights) }), [today, option.openMonths, fullNights]);
  const { lastCheckOut } = bookingWindow(today);
  const firstMonth = monthKey(today), lastMonth = monthKey(addDays(lastCheckOut, -1));
  const initialMonth = useMemo(() => {
    for (let key = firstMonth; key <= lastMonth; key = shiftMonth(key, 1)) if (rules.openMonths.has(monthOf(firstOfMonth(key)))) return key;
    return firstMonth;
  }, [firstMonth, lastMonth, rules]);

  const [month, setMonth] = useState(initialMonth);
  const [checkIn, setCheckIn] = useState<string | null>(null);
  const [checkOut, setCheckOut] = useState<string | null>(null);
  const [guests, setGuests] = useState(Math.min(2, option.maxPeople));
  const [errors, setErrors] = useState<Partial<Record<BookingErrorKey, string>>>({});
  const [status, setStatus] = useState<Status>({ state: "idle" });

  const bookable = (date: string) => nightBookable(date, rules);
  /** Check-out candidates: after check-in, within the stay limit, with every night in between free. */
  const canCheckOut = (date: string) => {
    if (!checkIn || date <= checkIn || date > lastCheckOut || nightCount(checkIn, date) > MAX_BOOKING_NIGHTS) return false;
    for (let night = checkIn; night < date; night = addDays(night, 1)) if (!bookable(night)) return false;
    return true;
  };
  const choosingCheckOut = checkIn !== null && checkOut === null;

  function pick(date: string) {
    if (choosingCheckOut && canCheckOut(date)) { setCheckOut(date); setErrors(e => ({ ...e, dates: undefined })); return; }
    if (bookable(date)) { setCheckIn(date); setCheckOut(null); }
  }

  const nights = checkIn && checkOut ? nightCount(checkIn, checkOut) : 0;
  const paid = paidNights(nights, option.secondNightFree);
  const total = bookingTotal({ pricePerPerson: option.pricePerPerson, guests, nights, secondNightFree: option.secondNightFree });

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status.state === "sending") return;
    if (!checkIn || !checkOut) { setErrors({ dates: labels.errors.dates }); document.getElementById(`${id}-cal`)?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    const form = new FormData(e.currentTarget);
    const body = { optionId: option.id, checkIn, checkOut, guests, name: form.get("name"), email: form.get("email"), phone: form.get("phone"), notes: form.get("notes") ?? "", consent: form.get("consent") === "on", website: form.get("website") ?? "" };
    setStatus({ state: "sending" });
    setErrors({});
    try {
      const response = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({})) as { ok?: boolean; id?: number; error?: string; message?: string; fields?: Record<string, BookingErrorKey> };
      if (response.ok && data.ok && data.id) { setStatus({ state: "done", id: data.id, email: String(body.email) }); document.getElementById(`${id}-top`)?.scrollIntoView({ behavior: "smooth" }); return; }
      if (data.fields) setErrors(Object.fromEntries(Object.entries(data.fields).map(([field, key]) => [field === "checkIn" || field === "checkOut" ? "dates" : field, labels.errors[key] ?? labels.errors.server])));
      setStatus({ state: "error", message: data.message ?? (data.error === "rate" ? labels.errors.rate : data.error === "invalid" ? labels.errors.fix : labels.errors.server) });
    } catch {
      setStatus({ state: "error", message: labels.errors.server });
    }
  }

  if (status.state === "done") {
    return (
      <div className="s-form-done" role="status" id={`${id}-top`}>
        <p className="s-h3" style={{ fontWeight: 700 }}>{labels.done.title}</p>
        <p className="s-body">{labels.done.body(status.id, status.email)}</p>
        <button type="button" className="s-link" style={{ background: "none", border: 0, padding: 0, justifySelf: "start" }} onClick={() => { setStatus({ state: "idle" }); setCheckIn(null); setCheckOut(null); }}>{labels.done.again}</button>
      </div>
    );
  }

  // Calendar cells for the shown month, Sunday-first (the grid itself flows right-to-left).
  const first = firstOfMonth(month);
  const days: string[] = [];
  for (let d = first; monthKey(d) === month; d = addDays(d, 1)) days.push(d);
  // The 1st of a month also names its month, so month boundaries stand out.
  const dayContent = (date: string) => date.endsWith("-01") ? <>1<small className="s-cal__month">{monthShort.format(asDate(date))}</small></> : Number(date.slice(8, 10));
  // Neighbouring months' days complete the first and last weeks; they are shown but can't be picked here.
  const outsideCells = (from: number, to: number, start: string) =>
    Array.from({ length: to - from }, (_, i) => addDays(start, from + i)).map(date => <span key={date} className={`s-cal__day s-cal__day--outside${date.endsWith("-01") ? " is-first" : ""}`} aria-hidden="true">{dayContent(date)}</span>);
  const lastDay = days[days.length - 1]!;

  const field = (name: "name" | "email" | "phone", label: string, input: (props: { id: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) => React.ReactNode) => (
    <div className="s-field">
      <label htmlFor={`${id}-${name}`}>{label} <span className="s-req" aria-hidden="true">*</span></label>
      {input({ id: `${id}-${name}`, "aria-invalid": errors[name] ? true : undefined, "aria-describedby": errors[name] ? `${id}-${name}-error` : undefined })}
      {errors[name] && <span className="s-field-error" id={`${id}-${name}-error`}>{errors[name]}</span>}
    </div>
  );

  return (
    <form className="s-book" onSubmit={onSubmit} id={`${id}-top`} noValidate={false}>
      <div className="s-book__main">
        <section className="s-book__dates" aria-labelledby={`${id}-dates`}>
          <h2 id={`${id}-dates`} className="s-h3">{labels.datesTitle}</h2>
          <p className="s-hint">{choosingCheckOut ? labels.pickCheckOut : labels.datesHint}</p>
          <div className="s-cal" id={`${id}-cal`}>
            <div className="s-cal__nav">
              <button type="button" className="s-cal__step" onClick={() => setMonth(m => shiftMonth(m, -1))} disabled={month <= firstMonth} aria-label={labels.prevMonth}><span className="s-cal__prev"><Arrow /></span></button>
              <p className="s-cal__title" aria-live="polite">{monthTitle.format(asDate(first))}</p>
              <button type="button" className="s-cal__step" onClick={() => setMonth(m => shiftMonth(m, 1))} disabled={month >= lastMonth} aria-label={labels.nextMonth}><Arrow /></button>
            </div>
            <div className="s-cal__grid" role="group" aria-label={monthTitle.format(asDate(first))}>
              {labels.weekdays.map(w => <span key={w} className="s-cal__head" aria-hidden="true">{w}</span>)}
              {outsideCells(-asDate(first).getUTCDay(), 0, first)}
              {days.map(date => {
                const enabled = choosingCheckOut ? canCheckOut(date) || bookable(date) : bookable(date);
                const isStart = date === checkIn, isEnd = date === checkOut;
                const inRange = checkIn && checkOut && date > checkIn && date < checkOut;
                const cls = ["s-cal__day", date.endsWith("-01") && "is-first", isStart && "is-start", isEnd && "is-end", inRange && "is-range", date === today && "is-today"].filter(Boolean).join(" ");
                return (
                  <button key={date} type="button" className={cls} disabled={!enabled} aria-pressed={isStart || isEnd} onClick={() => pick(date)}
                    aria-label={`${dayTitle.format(asDate(date))}${isStart ? ` · ${labels.checkIn}` : ""}${isEnd ? ` · ${labels.checkOut}` : ""}`}>
                    {dayContent(date)}
                  </button>
                );
              })}
              {outsideCells(1, 7 - asDate(lastDay).getUTCDay(), lastDay)}
            </div>
          </div>
          {errors.dates && <p className="s-field-error" role="alert">{errors.dates}</p>}
          {checkIn && (
            <p className="s-book__picked">
              <span>{labels.checkIn}: <strong>{shortDate.format(asDate(checkIn))}</strong></span>
              {checkOut && <span>{labels.checkOut}: <strong>{shortDate.format(asDate(checkOut))}</strong></span>}
              <button type="button" className="s-link" style={{ background: "none", border: 0, padding: 0 }} onClick={() => { setCheckIn(null); setCheckOut(null); }}>{labels.clear}</button>
            </p>
          )}
        </section>

        <section className="s-form" aria-labelledby={`${id}-details`}>
          <h2 id={`${id}-details`} className="s-h3">{labels.detailsTitle}</h2>
          {status.state === "error" && <p className="s-form-status s-form-status--error" role="alert">{status.message}</p>}
          <div className="s-hp" aria-hidden="true">
            <label htmlFor={`${id}-website`}>website</label>
            <input id={`${id}-website`} name="website" type="text" tabIndex={-1} autoComplete="off" />
          </div>
          <div className="s-field">
            <label htmlFor={`${id}-guests`}>{labels.guests}</label>
            <select id={`${id}-guests`} className="s-input" value={guests} onChange={e => setGuests(Number(e.target.value))}>
              {Array.from({ length: option.maxPeople }, (_, i) => i + 1).map(n => <option key={n} value={n}>{labels.guestsCount(n)}</option>)}
            </select>
            {errors.guests && <span className="s-field-error">{errors.guests}</span>}
          </div>
          <div className="s-form__row">
            {field("name", fieldLabels.name, props => <input {...props} name="name" className="s-input" required minLength={2} maxLength={120} autoComplete="name" />)}
          </div>
          <div className="s-form__row">
            {field("email", fieldLabels.email, props => <input {...props} name="email" type="email" dir="ltr" className="s-input" required maxLength={200} autoComplete="email" />)}
            {field("phone", fieldLabels.phone, props => <input {...props} name="phone" type="tel" dir="ltr" className="s-input" required maxLength={20} autoComplete="tel" style={{ textAlign: "end" }} />)}
          </div>
          <div className="s-field">
            <label htmlFor={`${id}-notes`}>{labels.notes} <span className="s-hint">({optionalLabel})</span></label>
            <span className="s-hint" id={`${id}-notes-hint`}>{labels.notesHint}</span>
            <textarea id={`${id}-notes`} name="notes" className="s-input" maxLength={2000} aria-describedby={`${id}-notes-hint`} />
          </div>
          <div className="s-field">
            <label className="s-consent">
              <input type="checkbox" name="consent" value="on" required aria-invalid={errors.consent ? true : undefined} />
              <span>{labels.consent}</span>
            </label>
            {errors.consent && <span className="s-field-error">{errors.consent}</span>}
          </div>
        </section>
      </div>

      <aside className="s-book__summary s-tone-cream" aria-labelledby={`${id}-summary`}>
        <h2 id={`${id}-summary`} className="s-eyebrow">{labels.summaryTitle}</h2>
        {nights > 0 ? (
          <dl className="s-book__lines">
            <div><dt>{shortDate.format(asDate(checkIn!))} – {shortDate.format(asDate(checkOut!))}</dt><dd>{labels.nights(nights)}</dd></div>
            <div><dt>{labels.guestsCount(guests)} × {money.format(option.pricePerPerson)}</dt><dd>{labels.nights(paid)}</dd></div>
            {nights > paid && <div className="s-book__free"><dt>{labels.freeNights(nights - paid)}</dt><dd>{money.format(0)}</dd></div>}
            <div className="s-book__total"><dt>{labels.total}</dt><dd>{money.format(total)}</dd></div>
          </dl>
        ) : <p className="s-body">{labels.noDates}</p>}
        <button type="submit" className="s-btn s-btn--primary" disabled={status.state === "sending"} aria-busy={status.state === "sending"}>
          {status.state === "sending" ? labels.sending : labels.submit} <Arrow />
        </button>
        <p className="s-hint">{labels.paymentNote}</p>
      </aside>
    </form>
  );
}
