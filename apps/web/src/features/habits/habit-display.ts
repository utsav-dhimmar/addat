import type { SavedHabitEntry } from "@repo/schemas/habit";

/** How a day is stamped: not yet recorded, recorded but short, or complete. */
export type EntryState = "pending" | "incomplete" | "complete";

const numberFormat = new Intl.NumberFormat();
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "full", timeZone: "UTC" });
const dayFormat = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/** Formats an API calendar date without shifting it into another time zone. */
export function formatHabitDate(date: string) {
  return dateFormat.format(new Date(`${date}T00:00:00Z`));
}

/** Short weekday-and-day label for a history row, e.g. “Sat, Dec 6”. */
export function formatHabitDay(date: string) {
  return dayFormat.format(new Date(`${date}T00:00:00Z`));
}

/** Stamp state for a saved entry: a missing day is pending, a recorded one is scored. */
export function entryState(entry: SavedHabitEntry | undefined): EntryState {
  return entry ? (entry.complete ? "complete" : "incomplete") : "pending";
}

/** Stamp state for a boolean draft value as the status select stores it. */
export function booleanState(value: string): EntryState {
  return value === "true" ? "complete" : value === "false" ? "incomplete" : "pending";
}

/** Short completion status shared by Today cards and history rows. */
export function entryStatusLabel(entry: SavedHabitEntry | undefined) {
  return entry ? (entry.complete ? "Complete" : "Incomplete") : "No entry";
}

/** Detailed value shown for a saved history entry, including recorded zeroes. */
export function valueLabel(entry: SavedHabitEntry) {
  if (entry.type === "boolean") return entry.complete ? "Complete" : "Incomplete";
  return `${numberFormat.format(entry.value)} / ${numberFormat.format(entry.target)} · ${
    entry.complete ? "Complete" : "Incomplete"
  }`;
}

/** Formats a quantity target with the owner's locale. */
export function formatTarget(target: number) {
  return numberFormat.format(target);
}
