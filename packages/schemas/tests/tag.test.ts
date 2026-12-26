import { describe, expect, it } from "vitest";
import {
  createTagSchema,
  normalizeTagName,
  tagParamsSchema,
  tagNameSchema,
  tagSelectionLimit,
  tagSelectionSchema,
  updateTagSchema,
} from "../src/tag";

const ids = Array.from({ length: 6 }, (_, i) => `0b6aa72a-2d63-4c02-8a2c-6a5f420ee49${i}`);

describe("tag schemas", () => {
  it("trims names, preserves display case, and canonicalizes color", () => {
    expect(createTagSchema.parse({ name: " Work ", color: "#ab012f" })).toEqual({
      name: "Work",
      color: "#AB012F",
    });
    expect(normalizeTagName(" E\u0301cole ")).toBe(normalizeTagName("éCOLE"));
  });

  it("enforces the name and color boundaries", () => {
    expect(tagNameSchema.safeParse(" ").success).toBe(false);
    expect(tagNameSchema.safeParse("x".repeat(40)).success).toBe(true);
    expect(tagNameSchema.safeParse("x".repeat(41)).success).toBe(false);
    for (const color of ["#fff", "#12345678", "#12345g", "red"]) {
      expect(createTagSchema.safeParse({ name: "Work", color }).success).toBe(false);
    }
  });

  it("requires at least one editable field", () => {
    expect(updateTagSchema.safeParse({}).success).toBe(false);
    expect(updateTagSchema.safeParse({ name: "Work" }).success).toBe(true);
    expect(updateTagSchema.safeParse({ color: "#123456" }).success).toBe(true);
    expect(updateTagSchema.safeParse({ name: "Work", id: "extra" }).success).toBe(false);
  });

  it("accepts UUID path parameters and rejects malformed tag IDs", () => {
    const id = "0b6aa72a-2d63-4c02-8a2c-6a5f420ee498";
    expect(tagParamsSchema.parse({ tagId: id })).toEqual({ tagId: id });
    for (const malformed of ["", "not-a-uuid", "0b6aa72a2d634c028a2c6a5f420ee498", "12345"]) {
      expect(tagParamsSchema.safeParse({ tagId: malformed }).success).toBe(false);
    }
    expect(tagParamsSchema.safeParse({}).success).toBe(false);
    expect(tagParamsSchema.safeParse({ tagId: 42 }).success).toBe(false);
  });

  it("accepts an empty selection and up to five distinct tags", () => {
    expect(tagSelectionLimit).toBe(5);
    expect(tagSelectionSchema.parse([])).toEqual([]);
    const five = ids.slice(0, 5);
    const first = five[0];
    if (!first) throw new Error("Missing fixture");
    expect(tagSelectionSchema.safeParse(five).success).toBe(true);
    // A case variant is the same tag, stored in canonical lowercase.
    expect(tagSelectionSchema.parse([first.toUpperCase(), ...five.slice(1)])).toEqual(five);
    for (const bad of [ids, [...five, ids[5]], [first, first.toUpperCase(), ...five.slice(1)]])
      expect(tagSelectionSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects malformed selections and duplicate identities", () => {
    const [id] = ids;
    if (id === undefined) throw new Error("Missing fixture");
    for (const bad of [
      id,
      [id, "not-a-uuid"],
      [id, ""],
      [id, "0b6aa72a2d634c028a2c6a5f420ee498"],
      [id, 42],
      [id, null],
      [id, id],
      [id, id.toUpperCase()],
      { tagIds: [id] },
    ])
      expect(tagSelectionSchema.safeParse(bad).success).toBe(false);
    expect(tagSelectionSchema.safeParse(undefined).success).toBe(false);
  });
});
