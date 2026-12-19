import { it, expect } from "vitest";
import { weekDates, weekMonday } from "../src/iso-week";
it("selects complete ISO weeks independently of DST and year boundaries", () => {
  expect(weekMonday("2027-01-01")).toBe("2026-12-28");
  expect(weekMonday("2025-12-31")).toBe("2025-12-29");
  expect(weekDates("2024-02-28")[3]).toBe("2024-02-29");
  for (const date of ["2026-03-08", "2026-11-01", "2027-01-03"]) {
    expect(weekDates(date)[6]).toBe(date);
    expect(weekDates(weekDates(date, 1)[0] ?? "", -1)).toEqual(weekDates(date));
  }
  expect(() => weekDates("2025-02-29")).toThrow();
});
