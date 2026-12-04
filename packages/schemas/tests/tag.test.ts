import { describe, expect, it } from "vitest";
import { createTagSchema, normalizeTagName, tagNameSchema, updateTagSchema } from "../src/tag";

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
});
