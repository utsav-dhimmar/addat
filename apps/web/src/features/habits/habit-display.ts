import type { SavedHabitEntry } from "@repo/schemas/habit";

const numberFormat = new Intl.NumberFormat();
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "full", timeZone: "UTC" });

/** Formats an API calendar date without shifting it into another time zone. */
export function formatHabitDate(date: string) {
  return dateFormat.format(new Date(`${date}T00:00:00Z`));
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
