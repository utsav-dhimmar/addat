import { afterEach, describe, expect, it, vi } from "vitest";
import { requestPublic, requestWithAccess, requestWithToken } from "@/shared/http/request";
import { RequestAccessError, RequestError, type ApiPath } from "@/shared/http/request.types";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const parse = (body: unknown) => body;

/** A stand-in for a Zod parser: only the expected shape is accepted. */
const strictParse = (body: unknown) => {
  if (body && typeof body === "object" && "ok" in body) return body;
  throw new Error("unexpected payload");
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("same-origin HTTP transport", () => {
  it("requests a public path without credentials or a token", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => json({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const parseBody = vi.fn(parse);
    const signal = new AbortController().signal;

    await expect(requestPublic("/api/health", { signal, parse: parseBody })).resolves.toEqual({
      ok: true,
    });

    expect(fetchMock).toHaveBeenCalledWith("/api/health", {
      method: "GET",
      headers: {},
      signal,
    });
    expect(parseBody).toHaveBeenCalledWith({ ok: true });
  });

  it("obtains a fresh token for each authenticated request", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json({ uid: "owner" }))
      .mockResolvedValueOnce(json({ uid: "owner" }));
    vi.stubGlobal("fetch", fetchMock);
    const getIdToken = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce("first")
      .mockResolvedValueOnce("second");

    await requestWithToken({ getIdToken }, "/api/auth/session", { parse });
    await requestWithToken({ getIdToken }, "/api/auth/session", { parse });

    expect(getIdToken).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toEqual({ Authorization: "Bearer first" });
    expect(fetchMock.mock.calls[1]?.[1]?.headers).toEqual({ Authorization: "Bearer second" });
  });

  it("restricts requests to same-origin /api/ paths before fetching", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => json({}));
    vi.stubGlobal("fetch", fetchMock);

    for (const path of [
      "https://evil.test/api/health",
      "//evil.test/api/health",
      "api/health",
      "/api/../secret",
      "/api\\evil",
    ]) {
      // Deliberately invalid paths: the runtime guard must reject what types forbid.
      await expect(requestPublic(path as ApiPath, { parse })).rejects.toThrow(/same-origin/);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("validates JSON through the supplied parser and propagates malformed payloads", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => json({ unexpected: true })),
    );
    const checked = vi.fn(strictParse);

    await expect(requestPublic("/api/health", { parse: checked })).rejects.toThrow(
      "unexpected payload",
    );
    expect(checked).toHaveBeenCalledWith({ unexpected: true });
  });

  it("returns nothing for an empty 204 response without decoding a body", async () => {
    const response = new Response(null, { status: 204 });
    const jsonSpy = vi.spyOn(response, "json");
    const fetchMock = vi.fn<typeof fetch>(async () => response);
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      requestWithAccess(
        { getIdToken: async () => "token", signal: new AbortController().signal },
        "/api/tags/id",
        { method: "DELETE", empty: true },
      ),
    ).resolves.toBeUndefined();

    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe("DELETE");
    expect(jsonSpy).not.toHaveBeenCalled();
  });

  it("rejects a missing JSON result or an unexpected delete result", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(new Response(null, { status: 204 }))
        .mockResolvedValueOnce(json({})),
    );
    await expect(requestPublic("/api/health", { parse: (body) => body })).rejects.toThrow(
      "Unexpected API response",
    );
    await expect(requestPublic("/api/tags", { method: "DELETE", empty: true })).rejects.toThrow(
      "Unexpected API response",
    );
  });
  it("combines lifetime and query cancellation and reports a scoped access failure", async () => {
    const onAccessFailure = vi.fn();
    const lifetime = new AbortController();
    const query = new AbortController();
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      requestWithAccess(
        {
          getIdToken: async () => "token",
          signal: lifetime.signal,
          onAccessFailure,
        },
        "/api/habits",
        { signal: query.signal, parse: (body) => body },
      ),
    ).rejects.toEqual(new RequestAccessError(403));

    const signal = fetchMock.mock.calls[0]?.[1]?.signal;
    expect(signal).toBeDefined();
    query.abort();
    expect(signal?.aborted).toBe(true);
    expect(lifetime.signal.aborted).toBe(false);
    expect(onAccessFailure).toHaveBeenCalledWith(403);
  });

  it("surfaces safe error messages and statuses for feature mapping", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => json({ error: "already exists" }, 409)),
    );
    await expect(
      requestPublic("/api/tags", { method: "POST", body: {}, parse: (body) => body }),
    ).rejects.toEqual(new RequestError(409, "already exists"));
  });

  it("carries the field an error names, and nothing else from the body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () =>
        json({ error: "A selected tag is gone", field: "tagIds", owner: "secret" }, 400),
      ),
    );
    const failure = await requestPublic("/api/habits", {
      method: "POST",
      body: {},
      parse: (body) => body,
    }).catch((error: unknown) => error);
    expect(failure).toEqual(new RequestError(400, "A selected tag is gone", "tagIds"));
    expect(failure).toBeInstanceOf(RequestError);
    expect(failure).toHaveProperty("field", "tagIds");
    expect(failure).not.toHaveProperty("owner");
    // A blank or non-string field is dropped rather than trusted.
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => json({ error: "Invalid input", field: 7 }, 400)),
    );
    await expect(
      requestPublic("/api/habits", { method: "POST", body: {}, parse: (body) => body }),
    ).rejects.toEqual(new RequestError(400, "Invalid input"));
  });

  it("cancels while the token is still being resolved", async () => {
    const controller = new AbortController();
    let complete: ((token: string) => void) | undefined;
    const getIdToken = () =>
      new Promise<string>((resolve) => {
        complete = resolve;
      });
    const fetchMock = vi.fn<typeof fetch>(async () => json({}));
    vi.stubGlobal("fetch", fetchMock);

    const pending = requestWithToken({ getIdToken }, "/api/auth/session", {
      signal: controller.signal,
      parse: (body) => body,
    });
    controller.abort();
    complete?.("token");

    await expect(pending).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("cancels while the response body is still being decoded", async () => {
    const controller = new AbortController();
    let complete: ((body: unknown) => void) | undefined;
    const response = json({ ok: true });
    vi.spyOn(response, "json").mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    const fetchMock = vi.fn<typeof fetch>(async () => response);
    vi.stubGlobal("fetch", fetchMock);

    const pending = requestPublic("/api/health", {
      signal: controller.signal,
      parse: (body) => body,
    });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    controller.abort();
    complete?.({ ok: true });

    await expect(pending).rejects.toThrow();
  });
});
