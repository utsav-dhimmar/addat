import { describe, expect, it } from "vitest";
import {
  habitCompletion,
  nextCalendarDate,
  ownerCalendar,
  ownerDay,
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

describe("owner day", () => {
  it("bounds the owner date of an instant", () => {
    // 20:00Z on December 6 is already December 7 in Kolkata.
    expect(ownerDay(Date.parse("2026-12-06T20:00:00Z"), "Asia/Kolkata")).toEqual({
      date: "2026-12-07",
      start: Date.parse("2026-12-06T18:30:00Z"),
      end: Date.parse("2026-12-07T18:30:00Z"),
    });
  });

  it("starts at the instant itself at owner midnight", () => {
    const midnight = Date.parse("2026-12-06T18:30:00Z");
    expect(ownerDay(midnight, "Asia/Kolkata").start).toBe(midnight);
  });

  it.each([
    // The day clocks spring forward lasts 23 hours; the day they fall back lasts 25.
    ["2026-03-08T05:00:00Z", "2026-03-09T04:00:00Z"],
    ["2026-11-01T04:00:00Z", "2026-11-02T05:00:00Z"],
  ])("measures a daylight saving day exactly, from %s to %s", (start, end) => {
    expect(ownerDay(Date.parse(start), "America/New_York")).toMatchObject({
      start: Date.parse(start),
      end: Date.parse(end),
    });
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
