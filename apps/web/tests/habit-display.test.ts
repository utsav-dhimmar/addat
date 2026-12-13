import { describe, expect, it } from "vitest";
import type { SavedHabitEntry } from "@repo/schemas/habit";
import {
  booleanState,
  entryState,
  entryStatusLabel,
  formatHabitDate,
  formatHabitDay,
  formatTarget,
  valueLabel,
} from "@/features/habits/habit-display";

const booleanEntry: SavedHabitEntry = {
  habitId: "550e8400-e29b-41d4-a716-446655440000",
  date: "2026-12-07",
  type: "boolean",
  value: false,
  complete: false,
};

const quantityEntry: SavedHabitEntry = {
  ...booleanEntry,
  type: "quantity",
  value: 0,
  target: 5000,
  complete: false,
};

describe("shared habit display helpers", () => {
  it("distinguishes missing, false and zero values", () => {
    expect(entryStatusLabel(undefined)).toBe("No entry");
    expect(entryStatusLabel(booleanEntry)).toBe("Incomplete");
    expect(valueLabel(booleanEntry)).toBe("Incomplete");
    expect(valueLabel(quantityEntry)).toBe("0 / 5,000 · Incomplete");
  });

  it("formats API dates without shifting the calendar day", () => {
    expect(formatHabitDate("2026-12-07")).toMatch(/2026/);
    expect(formatHabitDate("2026-12-07")).toMatch(/December/);
    expect(formatTarget(5000)).toBe("5,000");
  });

  it("shows a completed quantity entry from a correction", () => {
    expect(valueLabel({ ...quantityEntry, value: 5000, complete: true })).toBe(
      "5,000 / 5,000 · Complete",
    );
  });

  it("maps saved entries and status drafts onto stamp states", () => {
    expect(entryState(undefined)).toBe("pending");
    expect(entryState(booleanEntry)).toBe("incomplete");
    expect(entryState({ ...booleanEntry, value: true, complete: true })).toBe("complete");
    expect(entryState({ ...quantityEntry, value: 4100 })).toBe("incomplete");
    expect(booleanState("")).toBe("pending");
    expect(booleanState("true")).toBe("complete");
    expect(booleanState("false")).toBe("incomplete");
  });

  it("labels a history day with its weekday", () => {
    // Word order follows the runtime locale; the weekday proves the day was not shifted.
    const label = formatHabitDay("2026-12-07");
    expect(label).toMatch(/^Mon, /);
    expect(label).toMatch(/\b7\b/);
  });
});
