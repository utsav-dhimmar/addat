import { describe, expect, it } from "vitest";
import { isoWeek, isoWeekLabel, isoWeekNumber, isoWeekYear } from "../src/iso-week";

describe("isoWeekNumber", () => {
  it("returns week 1 for the first Thursday of the year", () => {
    // 2026-01-01 is a Thursday, so it opens 2026-W01
    expect(isoWeekNumber("2026-01-01")).toBe(1);
  });

  it("keeps the trailing Sunday in week 1 and rolls on Monday", () => {
    expect(isoWeekNumber("2026-01-04")).toBe(1);
    expect(isoWeekNumber("2026-01-05")).toBe(2);
  });

  it("assigns a late-December Monday to week 1 of the next year", () => {
    // 2025-12-29 is a Monday but belongs to 2026-W01
    expect(isoWeekNumber("2025-12-29")).toBe(1);
  });

  it("reports a 53-week long year correctly", () => {
    // 2026 starts on a Thursday, so it has 53 ISO weeks
    expect(isoWeekNumber("2026-12-31")).toBe(53);
  });

  it("assigns an early-January Friday to the last week of the previous year", () => {
    expect(isoWeekNumber("2027-01-01")).toBe(53);
  });
});

describe("isoWeekYear", () => {
  it("matches the calendar year mid-year", () => {
    expect(isoWeekYear("2026-06-15")).toBe(2026);
  });

  it("uses the week-year, not the calendar year, at year boundaries", () => {
    expect(isoWeekYear("2025-12-29")).toBe(2026);
    expect(isoWeekYear("2027-01-01")).toBe(2026);
    expect(isoWeekYear("2027-01-04")).toBe(2027);
  });
});

describe("isoWeekLabel", () => {
  it("zero-pads single-digit weeks", () => {
    expect(isoWeekLabel("2026-01-01")).toBe("2026-W01");
  });

  it("formats 53-week years without padding issues", () => {
    expect(isoWeekLabel("2026-12-31")).toBe("2026-W53");
  });
});

describe("isoWeek", () => {
  it("returns all components consistently", () => {
    expect(isoWeek("2027-01-04")).toEqual({
      weekNumber: 1,
      weekYear: 2027,
      label: "2027-W01",
    });
  });
});

describe("input validation", () => {
  it("rejects non-ISO strings", () => {
    expect(() => isoWeekNumber("01/01/2026")).toThrow(RangeError);
    expect(() => isoWeekNumber("2026-W01")).toThrow(RangeError);
  });

  it("rejects impossible calendar dates", () => {
    expect(() => isoWeekNumber("2026-02-30")).toThrow(RangeError);
    expect(() => isoWeekNumber("2026-13-01")).toThrow(RangeError);
  });
});
