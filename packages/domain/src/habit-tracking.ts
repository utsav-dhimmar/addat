export interface TargetRevision {
  effectiveDate: string;
  target: number;
}

/** Creates a calendar for the configured IANA timezone. */
export function ownerCalendar(timeZone: string | undefined) {
  if (!timeZone || /^[+-]/.test(timeZone)) {
    throw new RangeError("An IANA owner timezone is required");
  }
  const formatter = new Intl.DateTimeFormat("en", {
    timeZone,
    calendar: "iso8601",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return {
    timeZone,
    date(instant: Date): string {
      const parts = formatter.formatToParts(instant);
      const year = parts.find((part) => part.type === "year")?.value.padStart(4, "0");
      const month = parts.find((part) => part.type === "month")?.value;
      const day = parts.find((part) => part.type === "day")?.value;
      if (!year || !month || !day) throw new RangeError("Could not resolve owner calendar date");
      return `${year}-${month}-${day}`;
    },
  };
}

/** Gets the next day from a validated ISO calendar date. */
export function nextCalendarDate(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}

/** An owner date and the instants it begins and ends at, in milliseconds since the epoch. */
export interface OwnerDay {
  readonly date: string;
  readonly start: number;
  /** The first instant of the following owner date. */
  readonly end: number;
}

const DAY_MS = 86_400_000;

/**
 * First instant in `(from, to]` where `same` stops holding. `same(from)` must
 * hold and `same(to)` must not, and it may only turn false once in between.
 */
function firstChange(from: number, to: number, same: (instant: number) => boolean): number {
  let kept = from;
  let changed = to;
  while (changed - kept > 1) {
    const middle = Math.floor((kept + changed) / 2);
    if (same(middle)) kept = middle;
    else changed = middle;
  }
  return changed;
}

/**
 * The owner's calendar date that contains an instant, with its exact bounds.
 * The bounds come from comparing calendar dates, never from assuming a
 * 24-hour day, so they stay exact across daylight saving changes.
 */
export function ownerDay(instant: number, timeZone: string): OwnerDay {
  const { date } = ownerCalendar(timeZone);
  const day = date(new Date(instant));
  // No calendar date lasts 48 hours, so these brackets are on either side of its bounds.
  const isSame = (at: number) => date(new Date(at)) === day;
  return {
    date: day,
    start: firstChange(instant - 2 * DAY_MS, instant, (at) => !isSame(at)),
    end: firstChange(instant, instant + 2 * DAY_MS, isSame),
  };
}

export function targetForDate(revisions: readonly TargetRevision[], date: string) {
  return revisions.findLast((revision) => revision.effectiveDate <= date)?.target;
}

/** A missing entry has no completion result. */
export function habitCompletion(value: boolean | number | undefined, target?: number) {
  if (typeof value !== "number") return value;
  if (target === undefined) throw new RangeError("A quantity entry requires a target");
  return value >= target;
}
