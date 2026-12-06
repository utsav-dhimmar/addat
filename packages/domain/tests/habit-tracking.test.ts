import { describe, expect, it } from "vitest";
import {
  habitCompletion,
  nextCalendarDate,
  ownerCalendar,
  targetForDate,
} from "../src/habit-tracking";

describe("owner calendar", () => {
  it.each([
    ["2024-02-29T01:00:00Z", "America/New_York", "2024-02-28"],
    ["2024-02-29T23:00:00Z", "Asia/Kolkata", "2024-03-01"],
    ["2026-03-08T06:59:00Z", "America/New_York", "2026-03-08"],
    ["2026-03-08T07:01:00Z", "America/New_York", "2026-03-08"],
    ["2026-12-31T19:00:00Z", "Asia/Kolkata", "2027-01-01"],
  ])("maps %s in %s to %s", (instant, zone, date) => {
    expect(ownerCalendar(zone).date(new Date(instant))).toBe(date);
  });

  it.each([undefined, "", "wrong", "+05:30"])("rejects invalid timezone %s", (zone) => {
    expect(() => ownerCalendar(zone)).toThrow(RangeError);
  });

  it.each([
    ["2024-02-28", "2024-02-29"],
    ["2024-02-29", "2024-03-01"],
    ["2026-03-08", "2026-03-09"],
    ["2026-12-31", "2027-01-01"],
  ])("advances %s to %s", (date, next) => {
    expect(nextCalendarDate(date)).toBe(next);
  });
});

describe("daily completion", () => {
  it("uses the target effective for each date", () => {
    const revisions = [
      { effectiveDate: "2026-12-01", target: 5000 },
      { effectiveDate: "2026-12-06", target: 4000 },
    ];
    expect(targetForDate(revisions, "2026-11-30")).toBeUndefined();
    expect(habitCompletion(4500, targetForDate(revisions, "2026-12-05"))).toBe(false);
    expect(habitCompletion(4500, targetForDate(revisions, "2026-12-06"))).toBe(true);
    expect(habitCompletion(4000, 4000)).toBe(true);
  });

  it("distinguishes missing and recorded incomplete entries", () => {
    expect(habitCompletion(undefined)).toBeUndefined();
    expect(habitCompletion(false)).toBe(false);
    expect(habitCompletion(true)).toBe(true);
    expect(habitCompletion(0, 1)).toBe(false);
  });
});
