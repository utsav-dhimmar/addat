import { Hono } from "hono";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { requireOwner } from "../src/auth/require-owner";
import { verifyFirebaseToken } from "../src/auth/verify-token";
import { createAuthSessionRoutes } from "../src/auth/session-routes";
import type { WorkerEnv } from "../src/worker-env";

const env = { FIREBASE_PROJECT_ID: "project-1", ALLOWED_FIREBASE_UID: "owner" };

async function fixture() {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = await exportJWK(publicKey);
  const keys = createLocalJWKSet({ keys: [{ ...jwk, kid: "test-key", alg: "RS256" }] });
  const sign = (
    options: { uid?: string; project?: string; expired?: boolean; email?: string } = {},
  ) => {
    const project = options.project ?? "project-1";
    return new SignJWT({
      auth_time: Math.floor(Date.now() / 1000),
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
  const app = new Hono<WorkerEnv>()
    .use(
      "/private",
      requireOwner((token, project) => verifyFirebaseToken(token, project, keys)),
    )
    .get("/private", (c) => c.json(c.get("authUser")));
  const request = (token?: string, bindings = env) =>
    app.request(
      "/private",
      token ? { headers: { Authorization: `Bearer ${token}` } } : {},
      bindings,
    );
  return { sign, request };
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

describe("GET /api/auth/session", () => {
  it("returns the verified session and rejects missing or disallowed credentials", async () => {
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    const jwk = await exportJWK(publicKey);
    const keys = createLocalJWKSet({ keys: [{ ...jwk, kid: "session-key", alg: "RS256" }] });
    const token = (uid: string) =>
      new SignJWT({ auth_time: Math.floor(Date.now() / 1000), email: `${uid}@example.com` })
        .setProtectedHeader({ alg: "RS256", kid: "session-key" })
        .setSubject(uid)
        .setAudience("project-1")
        .setIssuer("https://securetoken.google.com/project-1")
        .setIssuedAt()
        .setExpirationTime("1h")
        .sign(privateKey);
    const routes = createAuthSessionRoutes((value, project) =>
      verifyFirebaseToken(value, project, keys),
    );
    const app = new Hono().route("/api", routes);
    const allowed = await app.request(
      "/api/auth/session",
      { headers: { Authorization: `Bearer ${await token("owner")}` } },
      env,
    );
    expect(allowed.status).toBe(200);
    expect(await allowed.json()).toEqual({ uid: "owner", email: "owner@example.com" });
    const missing = await app.request("/api/auth/session", {}, env);
    expect(missing.status).toBe(401);
    const denied = await app.request(
      "/api/auth/session",
      { headers: { Authorization: `Bearer ${await token("other")}` } },
      env,
    );
    expect(denied.status).toBe(403);
  });
});
