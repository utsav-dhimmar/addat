import { nextCalendarDate } from "./habit-tracking";

/** A saved day as a streak scan reads it: its date and confirmed completion. */
export interface RecordedDay {
  readonly date: string;
  readonly complete: boolean;
}

/** The bounds of a habit's eligible days, as the API reports them. */
export interface HabitPeriod {
  readonly startDate: string;
  /** The owner's date today. An archived habit ignores it. */
  readonly today: string;
  /** The archive date, or null while the habit is active. */
  readonly archivedDate: string | null;
}

/** The last eligible date: the archive date, or today while the habit is active. */
export function lastEligibleDate(period: HabitPeriod): string {
  return period.archivedDate ?? period.today;
}

/** Lifetime streak counts for one habit. */
export interface HabitStreaks {
  /**
   * The run ending on the last eligible date. An active habit's open today
   * keeps yesterday's run until it is complete; an archived habit has no open day.
   */
  readonly current: number;
  /** The greatest run over the habit's lifetime. */
  readonly longest: number;
}

/**
 * Counts streaks over a habit's saved days, given in date order. A run grows
 * only across adjacent complete dates; a recorded incomplete date or a missing
 * one ends it. An unfinished today leaves an active habit's yesterday's run
 * standing without extending it, while an unfinished archive date ends the run
 * at once. Days outside the eligible interval are never counted.
 */
export function habitStreaks(days: readonly RecordedDay[], period: HabitPeriod): HabitStreaks {
  const end = lastEligibleDate(period);
  let run = 0;
  let longest = 0;
  let lastComplete: string | undefined;
  for (const { date, complete } of days) {
    if (date < period.startDate) continue;
    if (date > end) break;
    if (!complete) {
      if (period.archivedDate === null && date === period.today) continue;
      run = 0;
      lastComplete = undefined;
      continue;
    }
    run = lastComplete !== undefined && nextCalendarDate(lastComplete) === date ? run + 1 : 1;
    lastComplete = date;
    longest = Math.max(longest, run);
  }
  const endsPeriod = lastComplete === end;
  const endsYesterday =
    period.archivedDate === null &&
    lastComplete !== undefined &&
    nextCalendarDate(lastComplete) === end;
  return { current: endsPeriod || endsYesterday ? run : 0, longest };
}
