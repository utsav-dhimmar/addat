import { lastEligibleDate } from "./habit-streaks";
import type { HabitPeriod, RecordedDay } from "./habit-streaks";

/**
 * A saved entry as a calendar inspection reads it: its value and the target in
 * effect that day. The API's saved entries already have this shape.
 */
export type CalendarEntry =
  | (RecordedDay & { readonly value: boolean })
  | (RecordedDay & { readonly value: number; readonly target: number });

/** How one date reads: complete, recorded incomplete, missing or ineligible. */
export type DayStatus = "complete" | "incomplete" | "missing" | "ineligible";

/** One date of a projected year; only a recorded date carries its entry. */
export type CalendarDay =
  | { readonly date: string; readonly status: "complete"; readonly entry: CalendarEntry }
  | { readonly date: string; readonly status: "incomplete"; readonly entry: CalendarEntry }
  | { readonly date: string; readonly status: "missing" }
  | { readonly date: string; readonly status: "ineligible" };

/** One calendar year of a habit, projected from its saved entries. */
export interface HabitYear {
  readonly year: number;
  /** January 1 through December 31, in date order. */
  readonly days: readonly CalendarDay[];
  /** Index in `days` where each month starts, January first. */
  readonly monthStarts: readonly number[];
  /** Weekday of January 1 with Monday first, 0 through 6. */
  readonly firstWeekday: number;
}

const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function yearOf(date: string): number {
  return Number(date.slice(0, 4));
}

/** Calendar years that hold at least one eligible day of the habit, earliest first. */
export function habitYears(period: HabitPeriod): number[] {
  const first = yearOf(period.startDate);
  const last = yearOf(lastEligibleDate(period));
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

/**
 * Projects one calendar year of a habit from its saved entries. Every date of
 * the year appears once. Eligibility is decided before any entry is read, so a
 * date outside the habit's interval is ineligible even if an entry exists, and
 * each recorded date keeps its own value and target rather than the latest ones.
 */
export function habitYear(
  year: number,
  entries: readonly CalendarEntry[],
  period: HabitPeriod,
): HabitYear {
  const saved = new Map(entries.map((entry) => [entry.date, entry]));
  const end = lastEligibleDate(period);
  const prefix = String(year).padStart(4, "0");
  const days: CalendarDay[] = [];
  const monthStarts: number[] = [];
  MONTH_LENGTHS.forEach((usual, index) => {
    monthStarts.push(days.length);
    const length = index === 1 && isLeapYear(year) ? 29 : usual;
    const month = `${prefix}-${String(index + 1).padStart(2, "0")}`;
    for (let day = 1; day <= length; day++) {
      const date = `${month}-${String(day).padStart(2, "0")}`;
      if (date < period.startDate || date > end) days.push({ date, status: "ineligible" });
      else {
        const entry = saved.get(date);
        if (!entry) days.push({ date, status: "missing" });
        else if (entry.complete) days.push({ date, status: "complete", entry });
        else days.push({ date, status: "incomplete", entry });
      }
    }
  });
  // Date's weekday is Sunday first; the grid starts on Monday.
  const sundayFirst = new Date(`${prefix}-01-01T00:00:00Z`).getUTCDay();
  return { year, days, monthStarts, firstWeekday: (sundayFirst + 6) % 7 };
}
