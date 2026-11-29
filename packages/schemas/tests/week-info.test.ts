import { describe, expect, it } from "vitest";
import { weekInfoQuerySchema, weekInfoResponseSchema } from "../src/week-info";

describe("weekInfoQuerySchema", () => {
  it("parses a valid ISO date query", () => {
    const result = weekInfoQuerySchema.safeParse({ date: "2026-01-01" });

    expect(result.success).toBe(true);
  });

  it("rejects a non-ISO date string", () => {
    const result = weekInfoQuerySchema.safeParse({ date: "01/01/2026" });

    expect(result.success).toBe(false);
  });

  it("rejects a missing date", () => {
    const result = weekInfoQuerySchema.safeParse({});

    expect(result.success).toBe(false);
  });
});

describe("weekInfoResponseSchema", () => {
  it("parses a valid week info response", () => {
    const result = weekInfoResponseSchema.safeParse({
      date: "2026-01-01",
      weekNumber: 1,
      weekYear: 2026,
      label: "2026-W01",
    });

    expect(result.success).toBe(true);
  });

  it("rejects a week number below 1", () => {
    const result = weekInfoResponseSchema.safeParse({
      date: "2026-01-01",
      weekNumber: 0,
      weekYear: 2026,
      label: "2026-W00",
    });

    expect(result.success).toBe(false);
  });

  it("rejects a week number above 53", () => {
    const result = weekInfoResponseSchema.safeParse({
      date: "2026-01-01",
      weekNumber: 54,
      weekYear: 2026,
      label: "2026-W54",
    });

    expect(result.success).toBe(false);
  });

  it("rejects a malformed label", () => {
    const result = weekInfoResponseSchema.safeParse({
      date: "2026-01-01",
      weekNumber: 1,
      weekYear: 2026,
      label: "week 1",
    });

    expect(result.success).toBe(false);
  });
});
