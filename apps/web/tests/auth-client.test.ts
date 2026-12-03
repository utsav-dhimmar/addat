import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthAccessError, verifySession } from "../src/auth/auth-client";

afterEach(() => vi.unstubAllGlobals());

describe("verifySession", () => {
  it("sends a fresh ID token and parses the session", async () => {
    const getIdToken = vi.fn(async () => "fresh-token");
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ uid: "owner" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const signal = new AbortController().signal;
    expect(await verifySession({ uid: "owner", getIdToken }, signal)).toEqual({ uid: "owner" });
    expect(getIdToken).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/session", {
      headers: { Authorization: "Bearer fresh-token" },
      signal,
    });
  });

  it("classifies denied and expired sessions", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 403 })),
    );
    await expect(verifySession({ uid: "other", getIdToken: async () => "token" })).rejects.toEqual(
      new AuthAccessError(403),
    );
  });
});
