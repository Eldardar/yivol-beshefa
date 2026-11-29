import { z } from "zod";

// Guest bookings of village sleeping options: pricing and date rules shared by the booking page (client),
// the booking API and the admin reports. Dates are ISO "YYYY-MM-DD"; a booking covers the nights [checkIn, checkOut).

export type BookingStatus = "PENDING" | "CONFIRMED" | "CANCELLED";
export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = { PENDING: "ממתינה לתשלום", CONFIRMED: "אושרה", CANCELLED: "בוטלה" };
/** Statuses that hold the dates (count against the option's units and appear in the reports). */
export const ACTIVE_BOOKING_STATUSES: readonly BookingStatus[] = ["PENDING", "CONFIRMED"];

/** How far ahead guests may book, in months from today. */
export const BOOKING_MONTHS_AHEAD = 12;
/** Longest single booking. */
export const MAX_BOOKING_NIGHTS = 30;

const day = (iso: string) => new Date(`${iso}T12:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(date: string, days: number): string {
  const d = day(date);
  d.setUTCDate(d.getUTCDate() + days);
  return iso(d);
}

/** Same day of month `months` later, clamped to the month's last day (Jan 31 + 1 → Feb 28/29). */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(y, m - 1 + months, Math.min(d, last), 12)));
}

export function nightCount(checkIn: string, checkOut: string): number {
  return Math.round((day(checkOut).getTime() - day(checkIn).getTime()) / 86_400_000);
}

/** Every night of the stay, as the date the night starts. */
export function stayNights(checkIn: string, checkOut: string): string[] {
  const out: string[] = [];
  for (let d = checkIn; d < checkOut; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Nights the guest pays for: with "every second night free", nights 2, 4, 6… cost nothing. */
export function paidNights(nights: number, secondNightFree: boolean): number {
  return secondNightFree ? Math.ceil(nights / 2) : nights;
}

/** Whether the stay's n-th night (0-based) is paid. */
export const isPaidNight = (index: number, secondNightFree: boolean) => !secondNightFree || index % 2 === 0;

export function bookingTotal(input: { pricePerPerson: number; guests: number; nights: number; secondNightFree: boolean }): number {
  return Math.round(input.pricePerPerson * input.guests * paidNights(input.nights, input.secondNightFree) * 100) / 100;
}

/** First night guests may book (today) and the latest allowed check-out date (12 months ahead). */
export function bookingWindow(today: string): { firstNight: string; lastCheckOut: string } {
  return { firstNight: today, lastCheckOut: addMonths(today, BOOKING_MONTHS_AHEAD) };
}

export const monthOf = (date: string) => Number(date.slice(5, 7));

/** A night can be booked when it is inside the window, its month is open, and a unit is still free. */
export function nightBookable(date: string, rules: { today: string; openMonths: ReadonlySet<number>; fullNights: ReadonlySet<string> }): boolean {
  const { firstNight, lastCheckOut } = bookingWindow(rules.today);
  return date >= firstNight && date < lastCheckOut && rules.openMonths.has(monthOf(date)) && !rules.fullNights.has(date);
}

/** Why a stay can't be booked, or null when it can. Messages are shown to guests as-is. */
export function stayProblem(checkIn: string, checkOut: string, rules: { today: string; openMonths: ReadonlySet<number>; fullNights: ReadonlySet<string> }): string | null {
  const nights = nightCount(checkIn, checkOut);
  if (!(nights >= 1)) return "יש לבחור תאריך עזיבה אחרי תאריך ההגעה";
  if (nights > MAX_BOOKING_NIGHTS) return `אפשר להזמין עד ${MAX_BOOKING_NIGHTS} לילות בהזמנה אחת`;
  const { firstNight, lastCheckOut } = bookingWindow(rules.today);
  if (checkIn < firstNight) return "אי אפשר להזמין תאריכים שעברו";
  if (checkOut > lastCheckOut) return `אפשר להזמין עד ${BOOKING_MONTHS_AHEAD} חודשים מראש`;
  for (const night of stayNights(checkIn, checkOut)) {
    if (!rules.openMonths.has(monthOf(night))) return "חלק מהלילות בחודש שאינו פתוח להזמנות";
    if (rules.fullNights.has(night)) return "חלק מהלילות כבר תפוסים";
  }
  return null;
}

// Public booking form. Error messages are field keys the form maps to Hebrew text.
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "dates");
export const bookingRequestSchema = z.object({
  optionId: z.coerce.number().int().positive("option"),
  checkIn: isoDate,
  checkOut: isoDate,
  guests: z.coerce.number().int("guests").min(1, "guests").max(50, "guests"),
  name: z.string().trim().min(2, "name").max(120, "tooLong"),
  email: z.string().trim().max(200, "tooLong").email("email"),
  phone: z.string().trim().regex(/^\+?[0-9\s\-()]{7,20}$/, "phone"),
  notes: z.string().trim().max(2000, "tooLong").default(""),
  consent: z.literal(true, { errorMap: () => ({ message: "consent" }) }),
}).strict();
export type BookingRequest = z.infer<typeof bookingRequestSchema>;
export type BookingErrorKey = "option" | "dates" | "guests" | "name" | "email" | "phone" | "tooLong" | "consent";
