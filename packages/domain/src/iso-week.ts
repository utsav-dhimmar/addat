const DAY_MS = 86_400_000;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** An ISO-8601 week, e.g. the week `2026-W01` of week-year 2026. */
export interface IsoWeek {
  weekNumber: number;
  weekYear: number;
  label: string;
}

function parseIsoDate(isoDate: string): Date {
  if (!ISO_DATE_PATTERN.test(isoDate)) {
    throw new RangeError(`Invalid ISO date: ${isoDate}`);
  }

  const parts = isoDate.split("-").map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];

  if (year === undefined || month === undefined || day === undefined) {
    throw new RangeError(`Invalid ISO date: ${isoDate}`);
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  const isCalendarValid =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;

  if (Number.isNaN(date.getTime()) || !isCalendarValid) {
    throw new RangeError(`Invalid ISO date: ${isoDate}`);
  }

  return date;
}

/** UTC midnight of the Thursday of the ISO week containing `isoDate`. */
function thursdayOf(isoDate: string): Date {
  const date = parseIsoDate(isoDate);
  // ISO weekday: Monday = 1 ... Sunday = 7
  const isoDayOfWeek = ((date.getUTCDay() + 6) % 7) + 1;
  return new Date(date.getTime() + (4 - isoDayOfWeek) * DAY_MS);
}

/**
 * ISO-8601 week number (1–53) for an ISO date string (`YYYY-MM-DD`).
 * Weeks start on Monday; week 1 is the week containing the first Thursday
 * of the week-year. Throws a RangeError for an invalid calendar date.
 */
export function isoWeekNumber(isoDate: string): number {
  const thursday = thursdayOf(isoDate);
  const yearStartMs = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  return Math.floor((thursday.getTime() - yearStartMs) / (7 * DAY_MS)) + 1;
}

/**
 * ISO week-year for an ISO date string (`YYYY-MM-DD`) — the year of the
 * Thursday of the date's week, which can differ from the calendar year
 * around year boundaries. Throws a RangeError for an invalid calendar date.
 */
export function isoWeekYear(isoDate: string): number {
  return thursdayOf(isoDate).getUTCFullYear();
}

/**
 * Formatted ISO week label, e.g. `2026-W01`, for an ISO date string
 * (`YYYY-MM-DD`). Throws a RangeError for an invalid calendar date.
 */
export function isoWeekLabel(isoDate: string): string {
  return `${isoWeekYear(isoDate)}-W${String(isoWeekNumber(isoDate)).padStart(2, "0")}`;
}

/** All ISO week components for an ISO date string (`YYYY-MM-DD`). */
export function isoWeek(isoDate: string): IsoWeek {
  return {
    weekNumber: isoWeekNumber(isoDate),
    weekYear: isoWeekYear(isoDate),
    label: isoWeekLabel(isoDate),
  };
}

/** Return the seven civil dates around a date, shifting whole weeks in UTC. */
export function weekDates(date: string, offset = 0) {
  const day = parseIsoDate(date);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7) + offset * 7);
  return Array.from({ length: 7 }, () => {
    const value = day.toISOString().slice(0, 10);
    parseIsoDate(value);
    day.setUTCDate(day.getUTCDate() + 1);
    return value;
  });
}

/** Return the Monday key of a complete, representable ISO week. */
export function weekMonday(date: string) {
  const [monday] = weekDates(date);
  if (!monday) throw new RangeError("Invalid week");
  return monday;
}
