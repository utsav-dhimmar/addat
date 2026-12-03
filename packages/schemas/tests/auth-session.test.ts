import { describe, expect, it } from "vitest";
import { authErrorSchema, authSessionSchema } from "../src/auth-session";

describe("auth session schemas", () => {
  it("accepts a UID with or without an email", () => {
    expect(authSessionSchema.parse({ uid: "owner" })).toEqual({ uid: "owner" });
    expect(authSessionSchema.parse({ uid: "owner", email: "owner@example.com" })).toEqual({
      uid: "owner",
      email: "owner@example.com",
    });
  });

  it("rejects missing UID and malformed email", () => {
    expect(authSessionSchema.safeParse({ email: "owner@example.com" }).success).toBe(false);
    expect(authSessionSchema.safeParse({ uid: "owner", email: "invalid" }).success).toBe(false);
  });

  it("requires a nonempty error message", () => {
    expect(authErrorSchema.safeParse({ error: "Unauthorized" }).success).toBe(true);
    expect(authErrorSchema.safeParse({ error: "" }).success).toBe(false);
  });
});
