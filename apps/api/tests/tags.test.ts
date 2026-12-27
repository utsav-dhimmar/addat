import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { createTagRoutes } from "../src/tags/tag-routes";
import { TagRepositoryError } from "../src/tags/tag-repository";

const env = { FIREBASE_PROJECT_ID: "demo-addat", ALLOWED_FIREBASE_UID: "owner" };
const id = "550e8400-e29b-41d4-a716-446655440000";
const tag = { id, name: "Work", color: "#112233" };

async function verify(token: string) {
  if (token === "invalid") throw new Error("Invalid token");
  return { sub: token, auth_time: 0 };
}

function fixture() {
  const repo = {
    list: vi.fn(async () => [tag]),
    create: vi.fn(async () => tag),
    update: vi.fn(async () => tag),
    remove: vi.fn(async () => {}),
  };
  const open = vi.fn(async () => repo);
  const app = new Hono().route(
    "/api",
    createTagRoutes(verify, open, async () => undefined),
  );
  return { app, repo, open };
}

describe("tag API", () => {
  it("authenticates all four routes before validation or storage access", async () => {
    const { app, open } = fixture();
    for (const [method, path] of [
      ["GET", ""],
      ["POST", ""],
      ["PATCH", `/${id}`],
      ["DELETE", `/${id}`],
    ] as const) {
      const url = `/api/tags${path}`;
      expect((await app.request(url, { method }, env)).status).toBe(401);
      expect(
        (await app.request(url, { method, headers: { Authorization: "Bearer invalid" } }, env))
          .status,
      ).toBe(401);
      expect(
        (await app.request(url, { method, headers: { Authorization: "Bearer guest" } }, env))
          .status,
      ).toBe(403);
    }
    expect(open).not.toHaveBeenCalled();
  });

  it("validates requests and handles CRUD responses", async () => {
    const { app, repo } = fixture();
    const caller = { Authorization: "Bearer owner", "Content-Type": "application/json" };
    const request = (method: string, path = "", body?: string) =>
      app.request(
        `/api/tags${path}`,
        { method, headers: caller, ...(body === undefined ? {} : { body }) },
        env,
      );
    const listed = await request("GET");
    expect(listed.status).toBe(200);
    expect(listed.headers.get("Cache-Control")).toBe("no-store");
    expect(await listed.json()).toEqual([tag]);
    expect((await request("POST", "", "{")).status).toBe(400);
    expect((await request("POST", "", "{}")).status).toBe(400);
    expect(
      (await request("POST", "", JSON.stringify({ name: " Work ", color: "#abc123" }))).status,
    ).toBe(201);
    expect(repo.create).toHaveBeenCalledWith({ name: "Work", color: "#ABC123" });
    expect((await request("PATCH", `/${id}`, '{"name":"Changed"}')).status).toBe(200);
    expect(repo.update).toHaveBeenCalledWith(id, { name: "Changed" });
    expect((await request("DELETE", "/bad-id")).status).toBe(400);
    expect((await request("DELETE", `/${id}`)).status).toBe(204);

    repo.create.mockRejectedValueOnce(new TagRepositoryError("duplicate"));
    expect((await request("POST", "", '{"name":"Work","color":"#112233"}')).status).toBe(409);
    repo.remove.mockRejectedValueOnce(new TagRepositoryError("missing"));
    expect((await request("DELETE", `/${id}`)).status).toBe(404);
  });

  it("fails closed when storage credentials are absent", async () => {
    const app = new Hono().route(
      "/api",
      createTagRoutes(verify, undefined, async () => undefined),
    );
    const response = await app.request(
      "/api/tags",
      { headers: { Authorization: "Bearer owner" } },
      env,
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "Tag storage unavailable" });
  });
});
