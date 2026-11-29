// Wall-clock "HH:MM" → minutes since midnight.
export function toMinutes(time: string): number {
  const [h, m] = time.split(":");
  return Number(h) * 60 + Number(m);
}

// Hours between two "HH:MM" times; an end before the start is read as crossing midnight.
export function hoursBetween(startTime: string, endTime: string): number {
  let minutes = toMinutes(endTime) - toMinutes(startTime);
  if (minutes < 0) minutes += 24 * 60;
  return minutes / 60;
}

// Paid hours for a shift, rounded to the 0.01 step the quantity field accepts.
export function paidHours(startTime: string, endTime: string): number {
  return Math.round(hoursBetween(startTime, endTime) * 100) / 100;
}
