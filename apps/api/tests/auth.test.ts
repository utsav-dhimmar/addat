import { Hono } from "hono";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createOwnerSignOutReader,
  readSignOutAt,
  recordSignOutAt,
  resetOwnerSignOutCache,
} from "../src/auth/owner-session-store";
import type { ReadSignOutAt } from "../src/auth/owner-session-store";
import { requireOwner } from "../src/auth/require-owner";
import { verifyFirebaseToken } from "../src/auth/verify-token";
import { createAuthSessionRoutes } from "../src/auth/session-routes";
import type { WorkerEnv } from "../src/worker-env";
import { memoryFirestore } from "./memory-firestore";

const env = { FIREBASE_PROJECT_ID: "project-1", ALLOWED_FIREBASE_UID: "owner" };

afterEach(() => {
  resetOwnerSignOutCache();
  vi.restoreAllMocks();
});

async function fixture(readSession: ReadSignOutAt = async () => undefined) {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = await exportJWK(publicKey);
  const keys = createLocalJWKSet({ keys: [{ ...jwk, kid: "test-key", alg: "RS256" }] });
  const sign = (
    options: {
      uid?: string;
      project?: string;
      expired?: boolean;
      email?: string;
      authTime?: number;
    } = {},
  ) => {
    const project = options.project ?? "project-1";
    return new SignJWT({
      auth_time: options.authTime ?? Math.floor(Date.now() / 1000),
      ...(options.email ? { email: options.email } : {}),
    })
      .setProtectedHeader({ alg: "RS256", kid: "test-key" })
      .setSubject(options.uid ?? "owner")
      .setAudience(project)
      .setIssuer(`https://securetoken.google.com/${project}`)
      .setIssuedAt()
      .setExpirationTime(options.expired ? "-1s" : "1h")
      .sign(privateKey);
  };
  const verify = (token: string, project: string) => verifyFirebaseToken(token, project, keys);
  const app = new Hono<WorkerEnv>()
    .use("/private", requireOwner(verify, readSession))
    .get("/private", (c) => c.json(c.get("authUser")));
  const request = (token?: string, bindings = env) =>
    app.request(
      "/private",
      token ? { headers: { Authorization: `Bearer ${token}` } } : {},
      bindings,
    );
  return { sign, request, verify };
}

describe("owner authorization", () => {
  it("accepts an allowed signed token and returns verified identity", async () => {
    const { sign, request } = await fixture();
    const response = await request(await sign({ email: "owner@example.com" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ uid: "owner", email: "owner@example.com" });
  });

  it("rejects missing, malformed, expired, wrong-project, and wrong-signature tokens", async () => {
    const { sign, request } = await fixture();
    const another = await fixture();
    for (const token of [
      undefined,
      "malformed",
      await sign({ expired: true }),
      await sign({ project: "other" }),
      await another.sign(),
    ]) {
      const response = await request(token);
      expect(response.status).toBe(401);
      expect(response.headers.get("content-type")).toContain("application/json");
    }
  });

  it("rejects a valid token for another UID", async () => {
    const { sign, request } = await fixture();
    expect((await request(await sign({ uid: "other" }))).status).toBe(403);
  });

  it("rejects a sign-in at or before the floor and accepts a later sign-in", async () => {
    const floor = Math.floor(Date.now() / 1000) - 10;
    const read = vi.fn<ReadSignOutAt>(async () => floor);
    const { sign, request } = await fixture(read);
    for (const authTime of [floor - 1, floor]) {
      expect((await request(await sign({ authTime }))).status).toBe(401);
    }
    expect((await request(await sign({ authTime: floor + 1 }))).status).toBe(200);
    expect(read).toHaveBeenCalledTimes(3);
    expect(read).toHaveBeenCalledWith(env, "owner");
  });

  it("reads the sign-out record only for a verified owner and fails closed on read errors", async () => {
    const read = vi.fn<ReadSignOutAt>(async () => {
      throw new Error("Storage offline");
    });
    const { sign, request } = await fixture(read);
    expect((await request()).status).toBe(401);
    expect((await request("invalid")).status).toBe(401);
    expect((await request(await sign({ uid: "other" }))).status).toBe(403);
    expect(read).not.toHaveBeenCalled();
    const response = await request(await sign());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "Authentication unavailable" });
    expect(read).toHaveBeenCalledOnce();
  });

  it("rejects a signed token missing Firebase time claims", async () => {
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    const jwk = await exportJWK(publicKey);
    const keys = createLocalJWKSet({ keys: [{ ...jwk, kid: "time-key", alg: "RS256" }] });
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "RS256", kid: "time-key" })
      .setSubject("owner")
      .setAudience("project-1")
      .setIssuer("https://securetoken.google.com/project-1")
      .setIssuedAt()
      .sign(privateKey);
    await expect(verifyFirebaseToken(token, "project-1", keys)).rejects.toThrow(
      "Invalid Firebase token claims",
    );
  });

  it("fails closed when project ID or allowlist is missing", async () => {
    const { sign, request } = await fixture();
    const token = await sign();
    expect(
      (await request(token, { FIREBASE_PROJECT_ID: "", ALLOWED_FIREBASE_UID: "owner" })).status,
    ).toBe(503);
    expect(
      (await request(token, { FIREBASE_PROJECT_ID: "project-1", ALLOWED_FIREBASE_UID: "" })).status,
    ).toBe(503);
  });
});

async function authRoutesFixture() {
  const { sign, verify } = await fixture();
  const firestore = memoryFirestore();
  const read = vi.fn<ReadSignOutAt>((_, uid) => readSignOutAt(firestore.db, uid));
  const connect = vi.fn(async () => firestore.db);
  const app = new Hono().route("/api", createAuthSessionRoutes(verify, read, connect));
  const request = (operation: "session" | "sign-out", token?: string) =>
    app.request(
      `/api/auth/${operation}`,
      {
        method: operation === "session" ? "GET" : "POST",
        ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
      },
      env,
    );
  return { request, sign, read, connect, firestore };
}

async function cachedAuthRoutesFixture() {
  const { sign, verify } = await fixture();
  const firestore = memoryFirestore();
  const connect = vi.fn(async () => firestore.db);
  const read = createOwnerSignOutReader(connect);
  const app = new Hono().route("/api", createAuthSessionRoutes(verify, read, connect));
  const request = (operation: "session" | "sign-out", token?: string) =>
    app.request(
      `/api/auth/${operation}`,
      {
        method: operation === "session" ? "GET" : "POST",
        ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
      },
      env,
    );
  return { request, sign, connect, firestore };
}

describe("GET /api/auth/session", () => {
  it("returns the verified session and sets no-store on success and errors", async () => {
    const { request, sign, read } = await authRoutesFixture();
    const token = await sign({ email: "owner@example.com" });
    const allowed = await request("session", token);
    expect(allowed.status).toBe(200);
    expect(await allowed.json()).toEqual({ uid: "owner", email: "owner@example.com" });
    expect(allowed.headers.get("Cache-Control")).toBe("no-store");

    for (const [credential, status] of [
      [undefined, 401],
      [await sign({ uid: "other" }), 403],
    ] as const) {
      const response = await request("session", credential);
      expect(response.status).toBe(status);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }
    read.mockRejectedValueOnce(new Error("Storage offline"));
    const unavailable = await request("session", token);
    expect(unavailable.status).toBe(503);
    expect(unavailable.headers.get("Cache-Control")).toBe("no-store");
  });

  it("does not cache a failed sign-out read and retries storage on the next request", async () => {
    const { request, sign, firestore } = await cachedAuthRoutesFixture();
    const token = await sign();
    const requestSpy = vi
      .spyOn(firestore.db, "request")
      .mockRejectedValueOnce(new Error("Storage offline"));
    expect((await request("session", token)).status).toBe(503);
    expect((await request("session", token)).status).toBe(200);
    expect(requestSpy).toHaveBeenCalledTimes(2);
  });

  it("refuses invalid and non-owner tokens before consulting the cache or Firestore", async () => {
    const { request, sign, connect, firestore } = await cachedAuthRoutesFixture();
    expect((await request("session")).status).toBe(401);
    expect((await request("session", "invalid")).status).toBe(401);
    expect((await request("session", await sign({ uid: "other" }))).status).toBe(403);
    expect(connect).not.toHaveBeenCalled();
    expect(firestore.requests).toEqual([]);
  });

  it("reuses a cached sign-out time for five seconds before seeing another device's sign-out", async () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2027-01-02T12:00:00Z"));
    const { request, sign, firestore } = await cachedAuthRoutesFixture();
    const authTime = Math.floor(clock() / 1000);
    const token = await sign({ authTime });
    expect((await request("session", token)).status).toBe(200);

    await recordSignOutAt(firestore.db, "owner", authTime + 1);
    clock.mockReturnValue(Date.parse("2027-01-02T12:00:04.999Z"));
    expect((await request("session", token)).status).toBe(200);
    clock.mockReturnValue(Date.parse("2027-01-02T12:00:05Z"));
    expect((await request("session", token)).status).toBe(401);
  });
});

describe("POST /api/auth/sign-out", () => {
  it("records the current second and rejects the same token on the next request", async () => {
    const { request, sign, firestore } = await authRoutesFixture();
    const token = await sign();
    const before = Math.floor(Date.now() / 1000);
    const response = await request("sign-out", token);
    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const saved = await readSignOutAt(firestore.db, "owner");
    expect(saved).toBeGreaterThanOrEqual(before);
    expect(saved).toBeLessThanOrEqual(Math.floor(Date.now() / 1000));
    const session = await request("session", token);
    expect(session.status).toBe(401);
    expect(session.headers.get("Cache-Control")).toBe("no-store");
  });

  it("immediately refuses the same token in the isolate that recorded sign-out", async () => {
    const { request, sign, connect, firestore } = await cachedAuthRoutesFixture();
    const token = await sign();
    const response = await request("sign-out", token);
    expect(response.status).toBe(204);
    const connectsAfterWrite = connect.mock.calls.length;
    const storageAfterWrite = firestore.requests.length;
    const session = await request("session", token);
    expect(session.status).toBe(401);
    expect(session.headers.get("Cache-Control")).toBe("no-store");
    expect(connect).toHaveBeenCalledTimes(connectsAfterWrite);
    expect(firestore.requests.length).toBe(storageAfterWrite);
  });

  it("refuses missing, invalid or non-owner tokens before reading or writing storage", async () => {
    const { request, sign, connect, firestore } = await authRoutesFixture();
    for (const [credential, status] of [
      [undefined, 401],
      ["invalid", 401],
      [await sign({ uid: "other" }), 403],
    ] as const) {
      const response = await request("sign-out", credential);
      expect(response.status).toBe(status);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }
    expect(connect).not.toHaveBeenCalled();
    expect(firestore.requests).toEqual([]);
  });

  it("returns a non-cacheable 503 when the write cannot be made", async () => {
    const { request, sign, connect, firestore } = await authRoutesFixture();
    connect.mockRejectedValueOnce(new Error("Storage offline"));
    const response = await request("sign-out", await sign());
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ error: "Could not record sign-out" });
    expect(firestore.data.size).toBe(0);
  });
});
