import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthAccessError, verifySession } from "@/features/auth/session-query";
import type { AuthUser } from "@/features/auth/auth.types";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const owner: AuthUser = { uid: "owner", getIdToken: async () => "fresh-token" };

describe("session verification", () => {
  it("sends a fresh ID token through the shared transport and parses the session", async () => {
    const getIdToken = vi.fn(async () => "fresh-token");
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(JSON.stringify({ uid: "owner" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const signal = new AbortController().signal;

    await expect(verifySession({ ...owner, getIdToken }, signal)).resolves.toEqual({
      uid: "owner",
    });
    expect(getIdToken).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/session", {
      method: "GET",
      headers: { Authorization: "Bearer fresh-token" },
      signal,
    });
  });

  it("maps a denied response to an access error with its status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => new Response(null, { status: 403 })),
    );

    await expect(verifySession({ ...owner, uid: "other" })).rejects.toEqual(
      new AuthAccessError(403),
    );
  });

  it("rejects a malformed session payload", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(
        async () =>
          new Response(JSON.stringify({ unexpected: true }), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      ),
    );

    await expect(verifySession(owner)).rejects.toThrow();
  });

  it("cancels verification while its signal is aborted", async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => new Response(null, { status: 200 })),
    );
    const pending = verifySession(owner, controller.signal);
    controller.abort();

    await expect(pending).rejects.toThrow();
  });
});
