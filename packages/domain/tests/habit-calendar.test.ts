import { describe, expect, it } from "vitest";
import { habitYear, habitYears } from "../src/habit-calendar";
import type { CalendarEntry } from "../src/habit-calendar";
import type { HabitPeriod } from "../src/habit-streaks";

const today = "2026-12-07";
const active: HabitPeriod = { startDate: "2026-12-01", today, archivedDate: null };

/** A saved entry as the API returns it. Only the fields `CalendarEntry` reads matter here. */
type SavedQuantity = Extract<CalendarEntry, { value: number }> & {
  readonly type: "quantity";
  readonly habitId: string;
};

/** A saved quantity entry scored against the target in effect on its date. */
function quantity(date: string, value: number, target: number): SavedQuantity {
  return {
    type: "quantity",
    habitId: "habit",
    date,
    value,
    target,
    complete: value >= target,
  };
}

function statusOfYear(year: number, entries: readonly CalendarEntry[] = [], period = active) {
  return habitYear(year, entries, period).days.map((day) => day.status);
}

function dateOf(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

describe("eligible years", () => {
  it("lists the years the eligible interval touches, latest last", () => {
    expect(habitYears(active)).toEqual([2026]);
    expect(habitYears({ ...active, startDate: "2024-02-29" })).toEqual([2024, 2025, 2026]);
  });

  it("ends at the archive date rather than today", () => {
    const period: HabitPeriod = { ...active, today: "2027-03-01", archivedDate: "2026-12-05" };
    expect(habitYears({ ...period, startDate: "2025-11-30" })).toEqual([2025, 2026]);
  });
});

describe("year projection", () => {
  it.each([
    [2026, 365],
    [2024, 366],
  ])("lists every date of %i once, from January 1 through December 31", (year, count) => {
    const { days } = habitYear(year, [], active);
    const dates = new Set(days.map((day) => day.date));
    expect(days).toHaveLength(count);
    expect(dates.size).toBe(count);
    expect(days[0]?.date).toBe(`${year}-01-01`);
    expect(days.at(-1)?.date).toBe(`${year}-12-31`);
  });

  it("places each month and the first weekday", () => {
    // 2024 starts on a Monday and 2026 on a Thursday.
    expect(habitYear(2024, [], active)).toMatchObject({
      monthStarts: [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335],
      firstWeekday: 0,
    });
    expect(habitYear(2026, [], active)).toMatchObject({
      monthStarts: [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334],
      firstWeekday: 3,
    });
  });

  it("marks dates before the start date ineligible and the start date itself eligible", () => {
    const period: HabitPeriod = { ...active, startDate: "2026-06-15" };
    const { days } = habitYear(2026, [], period);
    const status = (month: number, day: number) =>
      days.find((item) => item.date === dateOf(2026, month, day))?.status;
    expect(status(6, 14)).toBe("ineligible");
    expect(status(6, 15)).toBe("missing");
    expect(status(12, 7)).toBe("missing");
  });

  it("marks future dates ineligible through an inclusive today", () => {
    const { days } = habitYear(2026, [], active);
    const status = (date: string) => days.find((day) => day.date === date)?.status;
    expect(status(today)).toBe("missing");
    expect(status("2026-12-08")).toBe("ineligible");
    expect(status("2026-12-31")).toBe("ineligible");
  });

  it("marks dates after the archive date ineligible through an inclusive archive date", () => {
    const period: HabitPeriod = { ...active, today: "2026-12-20", archivedDate: "2026-12-05" };
    const { days } = habitYear(2026, [], period);
    const status = (date: string) => days.find((day) => day.date === date)?.status;
    expect(status("2026-12-04")).toBe("missing");
    expect(status("2026-12-05")).toBe("missing");
    expect(status("2026-12-06")).toBe("ineligible");
  });

  it("keeps an entry outside the interval from ever showing", () => {
    const entries = [quantity("2026-11-30", 5000, 5000), quantity("2026-12-08", 5000, 5000)];
    const { days } = habitYear(2026, entries, active);
    for (const date of ["2026-11-30", "2026-12-08"]) {
      expect(days.find((day) => day.date === date)).toEqual({ date, status: "ineligible" });
    }
  });

  it("reads all four states and keeps zero and false apart from a missing date", () => {
    const entries = [
      { type: "boolean", habitId: "habit", date: "2026-12-01", value: true, complete: true },
      quantity("2026-12-02", 0, 5000),
      { type: "boolean", habitId: "habit", date: "2026-12-03", value: false, complete: false },
    ] as const;
    const { days } = habitYear(2026, entries, active);
    const day = (date: string) => days.find((item) => item.date === date);
    expect(day("2026-12-01")).toEqual({
      date: "2026-12-01",
      status: "complete",
      entry: expect.objectContaining({ value: true }),
    });
    expect(day("2026-12-02")).toEqual({
      date: "2026-12-02",
      status: "incomplete",
      entry: expect.objectContaining({ value: 0, target: 5000, complete: false }),
    });
    expect(day("2026-12-03")).toEqual({
      date: "2026-12-03",
      status: "incomplete",
      entry: expect.objectContaining({ value: false }),
    });
    expect(day("2026-12-04")).toEqual({ date: "2026-12-04", status: "missing" });
    expect(day("2026-12-08")).toEqual({ date: "2026-12-08", status: "ineligible" });
  });

  it("scores each entry against the target in effect on its own date", () => {
    const entries = [quantity("2026-12-04", 4500, 5000), quantity("2026-12-05", 4500, 4000)];
    const { days } = habitYear(2026, entries, active);
    expect(days[337]).toEqual(
      expect.objectContaining({
        date: "2026-12-04",
        status: "incomplete",
        entry: expect.objectContaining({ value: 4500, target: 5000 }),
      }),
    );
    expect(days[338]).toEqual(
      expect.objectContaining({
        date: "2026-12-05",
        status: "complete",
        entry: expect.objectContaining({ value: 4500, target: 4000 }),
      }),
    );
  });

  it("marks every date of a year outside the interval ineligible", () => {
    const period: HabitPeriod = { ...active, startDate: "2026-12-01", today: "2026-12-02" };
    expect(new Set(statusOfYear(2025, [], period))).toEqual(new Set(["ineligible"]));
  });
});
