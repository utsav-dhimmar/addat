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

export function targetForDate(revisions: readonly TargetRevision[], date: string) {
  return revisions.findLast((revision) => revision.effectiveDate <= date)?.target;
}

/** A missing entry has no completion result. */
export function habitCompletion(value: boolean | number | undefined, target?: number) {
  if (typeof value !== "number") return value;
  if (target === undefined) throw new RangeError("A quantity entry requires a target");
  return value >= target;
}
