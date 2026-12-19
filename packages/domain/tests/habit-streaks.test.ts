import { describe, expect, it } from "vitest";
import { nextCalendarDate } from "../src/habit-tracking";
import { habitStreaks } from "../src/habit-streaks";
import type { HabitPeriod, RecordedDay } from "../src/habit-streaks";

const today = "2026-12-07";
const active: HabitPeriod = { startDate: "2026-01-01", today, archivedDate: null };

/** One saved day, complete unless stated. */
function done(date: string, complete = true): RecordedDay {
  return { date, complete };
}

/** Consecutive saved days that begin on `first` and share one completion result. */
function run(first: string, count: number, complete = true): RecordedDay[] {
  return Array.from({ length: count }, (_, index) => {
    let date = first;
    for (let step = 0; step < index; step++) date = nextCalendarDate(date);
    return done(date, complete);
  });
}

describe("lifetime streaks of an active habit", () => {
  it("returns zero for empty history", () => {
    expect(habitStreaks([], active)).toEqual({ current: 0, longest: 0 });
  });

  it.each([
    ["missing", []],
    ["recorded incomplete", [done(today, false)]],
  ])("keeps yesterday's run while today is open and %s", (_kind, open) => {
    expect(habitStreaks([...run("2026-11-30", 7), ...open], active)).toEqual({
      current: 7,
      longest: 7,
    });
  });

  it("extends the run once today completes", () => {
    expect(habitStreaks([...run("2026-11-30", 7), done(today)], active)).toEqual({
      current: 8,
      longest: 8,
    });
  });

  it("ends the run on a recorded incomplete date", () => {
    const entries = [...run("2026-11-30", 6), done("2026-12-06", false), done(today)];
    expect(habitStreaks(entries, active)).toEqual({ current: 1, longest: 6 });
  });

  it("ends the run on a missing date", () => {
    expect(habitStreaks([done("2026-12-04"), ...run("2026-12-06", 2)], active)).toEqual({
      current: 2,
      longest: 2,
    });
  });

  it("returns zero when the last run ended before yesterday", () => {
    expect(habitStreaks(run("2026-11-30", 5), active)).toEqual({ current: 0, longest: 5 });
  });

  it("returns zero when yesterday and today are both incomplete", () => {
    expect(habitStreaks([done("2026-12-06", false), done(today, false)], active)).toEqual({
      current: 0,
      longest: 0,
    });
  });

  it("keeps the longest run after a later, shorter one", () => {
    const entries = [...run("2026-11-20", 5), done("2026-11-25", false), ...run("2026-12-05", 3)];
    expect(habitStreaks(entries, active)).toEqual({ current: 3, longest: 5 });
  });

  it("counts a run across January 1", () => {
    const newYear: HabitPeriod = { ...active, startDate: "2025-12-01", today: "2026-01-01" };
    const entries = ["2025-12-30", "2025-12-31", "2026-01-01"].map((date) => done(date));
    expect(habitStreaks(entries, newYear)).toEqual({ current: 3, longest: 3 });
  });

  it.each([
    ["missing", []],
    ["incomplete", [done("2024-02-29", false)]],
  ])("keeps February 28 and March 1 apart while February 29 is %s", (_kind, gap) => {
    const leap: HabitPeriod = { ...active, startDate: "2024-01-01", today: "2024-03-01" };
    const entries = [done("2024-02-28"), ...gap, done("2024-03-01")];
    expect(habitStreaks(entries, leap)).toEqual({ current: 1, longest: 1 });
  });

  it("joins the run once February 29 completes", () => {
    const leap: HabitPeriod = { ...active, startDate: "2024-01-01", today: "2024-03-01" };
    const entries = ["2024-02-28", "2024-02-29", "2024-03-01"].map((date) => done(date));
    expect(habitStreaks(entries, leap)).toEqual({ current: 3, longest: 3 });
  });

  it("treats February 28 and March 1 as adjacent in a common year", () => {
    const march: HabitPeriod = { ...active, startDate: "2026-01-01", today: "2026-03-01" };
    expect(habitStreaks([done("2026-02-28"), done("2026-03-01")], march)).toEqual({
      current: 2,
      longest: 2,
    });
  });

  it("never counts a day before the start date", () => {
    const period: HabitPeriod = { ...active, startDate: "2026-12-05" };
    expect(habitStreaks([...run("2026-12-01", 4), ...run("2026-12-05", 3)], period)).toEqual({
      current: 3,
      longest: 3,
    });
  });
});

/** An archived habit read on December 20; `today` no longer matters to it. */
function archived(archivedDate: string): HabitPeriod {
  return { startDate: "2026-11-01", today: "2026-12-20", archivedDate };
}

describe("final streak of an archived habit", () => {
  it("closes the run at once when the archive date is incomplete", () => {
    const entries = [...run("2026-12-01", 7), done("2026-12-08", false)];
    expect(habitStreaks(entries, archived("2026-12-08"))).toEqual({ current: 0, longest: 7 });
  });

  it("reads zero when the archive date has no entry", () => {
    expect(habitStreaks(run("2026-12-01", 7), archived("2026-12-08"))).toEqual({
      current: 0,
      longest: 7,
    });
  });

  it("restores the run when the archive date is corrected to complete", () => {
    const entries = [...run("2026-12-01", 7), done("2026-12-08")];
    expect(habitStreaks(entries, archived("2026-12-08"))).toEqual({ current: 8, longest: 8 });
  });

  it("never counts a day after the archive date", () => {
    const entries = [...run("2026-12-01", 7), ...run("2026-12-09", 3)];
    expect(habitStreaks(entries, archived("2026-12-07"))).toEqual({ current: 7, longest: 7 });
  });

  it("closes today as soon as the habit is archived", () => {
    const entries = [...run("2026-11-30", 7), done(today, false)];
    expect(habitStreaks(entries, active)).toEqual({ current: 7, longest: 7 });
    expect(habitStreaks(entries, { ...active, archivedDate: today })).toEqual({
      current: 0,
      longest: 7,
    });
  });
});
