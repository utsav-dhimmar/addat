import { describe, expect, it } from "vitest";
import { healthResponseSchema } from "../src/health-response";

describe("healthResponseSchema", () => {
  it("parses a valid health response", () => {
    const result = healthResponseSchema.safeParse({
      status: "ok",
      service: "addat-api",
      timestamp: "2026-11-29T12:00:00.000Z",
    });

    expect(result.success).toBe(true);
  });

  it("rejects an unknown status value", () => {
    const result = healthResponseSchema.safeParse({
      status: "degraded",
      service: "addat-api",
      timestamp: "2026-11-29T12:00:00.000Z",
    });

    expect(result.success).toBe(false);
  });

  it("rejects a malformed timestamp", () => {
    const result = healthResponseSchema.safeParse({
      status: "ok",
      service: "addat-api",
      timestamp: "yesterday-ish",
    });

    expect(result.success).toBe(false);
  });

  it("rejects a missing service name", () => {
    const result = healthResponseSchema.safeParse({
      status: "ok",
      timestamp: "2026-11-29T12:00:00.000Z",
    });

    expect(result.success).toBe(false);
  });
});
