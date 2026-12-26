import { describe, expect, it } from "vitest";
import {
  changeHabitSchema,
  createHabitSchema,
  historyRangeSchema,
  habitSummarySchema,
  saveHabitEntrySchema,
} from "../src/habit";

const [work, learning, health, travel, personal, focus] = Array.from(
  { length: 6 },
  (_, i) => `0b6aa72a-2d63-4c02-8a2c-6a5f420ee49${i}`,
);
if (!work || !learning || !health || !travel || !personal || !focus) {
  throw new Error("Missing tag fixture");
}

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

  it("takes optional tags at creation for both types and keeps omission distinct from clearing", () => {
    const boolean = createHabitSchema.parse({ name: "Read", type: "boolean", tagIds: [work] });
    const quantity = createHabitSchema.parse({
      name: "Walk",
      type: "quantity",
      target: 5000,
      tagIds: [learning, health],
    });
    expect(boolean).toEqual({ name: "Read", type: "boolean", tagIds: [work] });
    expect(quantity).toMatchObject({ tagIds: [learning, health], target: 5000 });
    // Omitted tags stay omitted, and an explicit empty set is kept as an empty set.
    expect(createHabitSchema.parse({ name: "Read", type: "boolean" })).toEqual({
      name: "Read",
      type: "boolean",
    });
    expect(createHabitSchema.parse({ name: "Read", type: "boolean", tagIds: [] })).toHaveProperty(
      "tagIds",
      [],
    );
    // UUID letters are case-insensitive, so an uppercase ID is the same tag.
    expect(
      createHabitSchema.parse({ name: "Read", type: "boolean", tagIds: [work.toUpperCase()] }),
    ).toHaveProperty("tagIds", [work]);
    for (const tagIds of [
      [work, work],
      [work, work.toUpperCase()],
      [work, learning, health, travel, personal, focus],
      [work, "not-a-uuid"],
      [work, 42],
      work,
    ])
      expect(createHabitSchema.safeParse({ name: "Read", type: "boolean", tagIds }).success).toBe(
        false,
      );
    expect(
      createHabitSchema.safeParse({
        name: "Walk",
        type: "quantity",
        target: 5000,
        tagIds: [work, work],
      }).success,
    ).toBe(false);
  });

  it("replaces tags only against the tag revision they were read at", () => {
    const setTags = { action: "setTags", tagIds: [work], tagRevision: 0 };
    expect(changeHabitSchema.parse(setTags)).toEqual(setTags);
    expect(changeHabitSchema.parse({ ...setTags, tagIds: [] })).toHaveProperty("tagIds", []);
    expect(changeHabitSchema.parse({ ...setTags, tagRevision: 7 })).toHaveProperty(
      "tagRevision",
      7,
    );
    for (const bad of [
      { tagIds: [work, work] },
      { tagIds: [work, learning, health, travel, personal, focus] },
      { tagIds: "work" },
      { tagRevision: -1 },
      { tagRevision: 1.5 },
      { tagRevision: "0" },
      { tagRevision: undefined },
      { tagRevision: null },
      { target: 1 },
    ])
      expect(changeHabitSchema.safeParse({ ...setTags, ...bad }).success).toBe(false);
    // The other actions carry no assignment fields.
    for (const other of [
      { action: "archive", tagIds: [work] },
      { action: "archive", tagRevision: 0 },
      { action: "setTarget", target: 5, tagIds: [work] },
      { action: "setTarget", tagIds: [] },
      { action: "resetTags" },
    ])
      expect(changeHabitSchema.safeParse(other).success).toBe(false);
  });

  it("requires resolved tags and a tag revision on every summary", () => {
    const base = {
      id: "550e8400-e29b-41d4-a716-446655440000",
      name: "Read",
      startDate: "2026-12-01",
      archivedDate: null,
      type: "boolean",
    };
    expect(habitSummarySchema.parse({ ...base, tagIds: [work], tagRevision: 3 })).toEqual({
      ...base,
      tagIds: [work],
      tagRevision: 3,
    });
    expect(habitSummarySchema.parse({ ...base, tagIds: [], tagRevision: 0 })).toHaveProperty(
      "tagIds",
      [],
    );
    for (const bad of [
      { tagIds: undefined },
      { tagRevision: undefined },
      { tagIds: [work, work] },
      { tagIds: null },
      { tagRevision: -1 },
      { tagRevision: 1.5 },
    ])
      expect(
        habitSummarySchema.safeParse({ ...base, tagIds: [], tagRevision: 0, ...bad }).success,
      ).toBe(false);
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
