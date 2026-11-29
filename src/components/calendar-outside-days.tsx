import { weekPadding } from "@/lib/dates";

const monthShort = new Intl.DateTimeFormat("he-IL", { month: "short", timeZone: "UTC" });

/** Short month name for a date ("דצמ׳"). */
export function shortMonthName(date: string): string {
  return monthShort.format(new Date(`${date}T12:00:00Z`));
}

/**
 * A calendar cell's day number. The 1st of every month (the shown month's and its neighbours') is labelled with
 * its month ("1 בדצמ׳") and drawn as a pill, so month boundaries stand out in the grid, like Google Calendar.
 */
export function DayNumber({ date }: { date: string }) {
  const day = Number(date.slice(8, 10));
  if (day !== 1) return <span className="calendar-day-number">{day}</span>;
  return <span className="calendar-day-number calendar-day-number--first">{day} {shortMonthName(date)}</span>;
}

/**
 * Inert, muted cells for the previous/next month's days that complete a grid's first (`leading`) or last
 * (`trailing`) week, so every row shows a whole week. `dates` are the grid's own dates, in order.
 */
export function OutsideDays({ dates, side, workweek = false }: { dates: string[]; side: "leading" | "trailing"; workweek?: boolean }) {
  if (dates.length === 0) return null;
  return weekPadding(dates[0]!, dates[dates.length - 1]!, { workweek })[side].map(date => (
    <div className="calendar-pad" key={date} aria-hidden="true">
      <DayNumber date={date} />
    </div>
  ));
}
