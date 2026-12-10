// Stay dates are calendar dates stored as @db.Date, so they're handled as UTC midnight.

const DAY_MS = 86_400_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Today's date as UTC midnight. */
export function utcToday(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * DAY_MS);
}

/** Whole days from `a` to `b` (both UTC midnight). */
export function daysBetween(a: Date, b: Date) {
  return Math.round((b.getTime() - a.getTime()) / DAY_MS);
}

/** "2026-12-06" → UTC midnight, or null if it isn't a real date. */
export function parseIsoDate(value: string | null | undefined) {
  if (!value || !ISO_DATE.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || toIsoDate(date) !== value ? null : date;
}

export function toIsoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

/**
 * Every date from `from` to `to` inclusive whose weekday (0 = Sunday) is in
 * `weekdays`.
 */
export function expandDates(from: Date, to: Date, weekdays: readonly number[]) {
  const days = new Set(weekdays);
  const dates: Date[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (days.has(d.getUTCDay())) dates.push(d);
  }
  return dates;
}

const localDateFormatters = new Map<string, Intl.DateTimeFormat>();

/**
 * Today's calendar date in a time zone (e.g. a hotel's), as UTC midnight. Late
 * evening in Sydney is already tomorrow there, even if it's still today in UTC.
 */
export function todayIn(timeZone: string, now = new Date()) {
  let f = localDateFormatters.get(timeZone);
  if (!f) {
    // en-CA formats dates as YYYY-MM-DD.
    f = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    localDateFormatters.set(timeZone, f);
  }
  return parseIsoDate(f.format(now)) ?? utcToday(now);
}

/** Each night of a stay: checkIn up to, not including, checkOut. */
export function stayNights(checkIn: Date, checkOut: Date) {
  const nights: Date[] = [];
  for (let d = checkIn; d < checkOut; d = addDays(d, 1)) nights.push(d);
  return nights;
}
