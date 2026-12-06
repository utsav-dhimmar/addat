import { describe, expect, it } from "vitest";
import {
  changeHabitSchema,
  createHabitSchema,
  historyRangeSchema,
  saveHabitEntrySchema,
} from "../src/habit";

describe("habit contracts", () => {
  it.each([
    { name: "   ", type: "boolean" },
    { name: "Read", type: "boolean", target: 1 },
    { name: "Walk", type: "quantity" },
    { name: "Walk", type: "quantity", target: 0 },
    { name: "Walk", type: "quantity", target: -1 },
    { name: "Walk", type: "quantity", target: Infinity },
  ])("rejects invalid habit %j", (habit) => {
    expect(createHabitSchema.safeParse(habit).success).toBe(false);
  });

  it("trims a name and accepts one change action", () => {
    expect(createHabitSchema.parse({ name: " Read ", type: "boolean" }).name).toBe("Read");
    expect(changeHabitSchema.safeParse({ action: "archive", target: 2 }).success).toBe(false);
    expect(changeHabitSchema.safeParse({ action: "setTarget", target: 2 }).success).toBe(true);
    expect(changeHabitSchema.safeParse({ action: "archive" }).success).toBe(true);
  });

  it.each([-1, Infinity, NaN, "0", null])("rejects invalid values: %s", (value) => {
    expect(saveHabitEntrySchema.safeParse({ value }).success).toBe(false);
  });

  it.each([false, true, 0, 2.5])("preserves recorded values: %s", (value) => {
    expect(saveHabitEntrySchema.parse({ value }).value).toBe(value);
  });

  it("accepts inclusive ranges and rejects invalid or reversed dates", () => {
    expect(historyRangeSchema.safeParse({ from: "2024-02-29", to: "2024-02-29" }).success).toBe(
      true,
    );
    expect(historyRangeSchema.safeParse({ from: "2026-02-29", to: "2026-03-01" }).success).toBe(
      false,
    );
    expect(historyRangeSchema.safeParse({ from: "2026-03-02", to: "2026-03-01" }).success).toBe(
      false,
    );
  });
});
