import { describe, expect, it } from "vitest";
import { isLeapYear, yearProgress } from "@/shared/year-progress";

describe("year progress", () => {
  it("applies the Gregorian leap-year rule", () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2026)).toBe(false);
    expect(isLeapYear(1900)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
  });

  it("places a date on a common year", () => {
    const progress = yearProgress(2026, 12, 13);
    expect(progress.dayOfYear).toBe(347);
    expect(progress.daysInYear).toBe(365);
    expect(progress.monthStarts[0]).toBe(0);
    expect(progress.monthStarts[11]).toBe(334);
    expect(yearProgress(2026, 1, 1).dayOfYear).toBe(1);
    expect(yearProgress(2026, 12, 31).dayOfYear).toBe(365);
  });

  it("gives a leap year one more day in February", () => {
    const progress = yearProgress(2024, 2, 29);
    expect(progress.dayOfYear).toBe(60);
    expect(progress.daysInYear).toBe(366);
    expect(progress.monthLengths[1]).toBe(29);
    expect(progress.monthStarts[2]).toBe(60);
    expect(yearProgress(2024, 12, 31).dayOfYear).toBe(366);
  });

  it("keeps month lengths and month starts consistent", () => {
    for (const year of [2024, 2026]) {
      const { monthLengths, monthStarts, daysInYear } = yearProgress(year, 6, 15);
      expect(monthLengths).toHaveLength(12);
      expect(monthStarts).toHaveLength(12);
      expect(monthLengths.reduce((sum, length) => sum + length, 0)).toBe(daysInYear);
    }
  });

  it("rejects dates that do not exist", () => {
    expect(() => yearProgress(2026, 2, 29)).toThrow(RangeError);
    expect(() => yearProgress(2026, 13, 1)).toThrow(RangeError);
    expect(() => yearProgress(2026, 0, 1)).toThrow(RangeError);
    expect(() => yearProgress(2026, 4, 31)).toThrow(RangeError);
    expect(() => yearProgress(2026, 12, 0)).toThrow(RangeError);
    expect(() => yearProgress(2026, 12.5, 1)).toThrow(RangeError);
  });
});
