import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { z } from "@hono/zod-openapi";
import { FirestoreError } from "../src/firestore";
import { createHabitRoutes } from "../src/habits/habit-routes";
import { createHabitRepository } from "../src/habits/habit-repository";
import { tagAssignmentResponse, tagCatalogPath } from "../src/tags/tag-lookup";
import { memoryFirestore } from "./memory-firestore";

const env = {
  FIREBASE_PROJECT_ID: "demo-addat",
  ALLOWED_FIREBASE_UID: "owner",
  OWNER_TIME_ZONE: "Asia/Kolkata",
};
const id = "550e8400-e29b-41d4-a716-446655440000";
const date = "2026-12-07";
/** A valid catalog UUID built from a single digit, for tag fixtures. */
const tag = (n: number) => `0b6aa72a-2d63-4c02-8a2c-6a5f420ee49${n}`;
const testRoutes = [
  ["GET", ""],
  ["POST", ""],
  ["PATCH", `/${id}`],
  ["PUT", `/${id}/entries/${date}`],
  ["GET", `/${id}/entries?from=${date}&to=${date}`],
  ["DELETE", `/${id}/entries/${date}`],
] as const;

function fixture() {
  const firestore = memoryFirestore();
  let now = new Date("2026-12-06T20:00:00Z");
  const open = vi.fn(async (_env: unknown, uid: string) =>
    createHabitRepository(firestore.db, uid),
  );
  const app = new Hono().route(
    "/api",
    createHabitRoutes(
      async (token) => {
        if (token === "invalid") throw new Error("Invalid token");
        return { sub: token, auth_time: 0 };
      },
      open,
      () => now,
      async () => undefined,
    ),
  );
  const request = (method: string, path = "", body?: string) =>
    app.request(
      `/api/habits${path}`,
      {
        method,
        headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
        ...(body === undefined ? {} : { body }),
      },
      env,
    );
  return {
    app,
    open,
    request,
    firestore,
    setNow: (instant: string) => {
      now = new Date(instant);
    },
  };
}

describe("habit API", () => {
  it("authorizes every route before validation and storage", async () => {
    const { app, open } = fixture();
    for (const [method, path] of testRoutes) {
      const url = `/api/habits${path}`;
      const signedOut = await app.request(url, { method }, env);
      expect(signedOut.status).toBe(401);
      expect(signedOut.headers.get("Cache-Control")).toBe("no-store");
      expect(
        (await app.request(url, { method, headers: { Authorization: "Bearer invalid" } }, env))
          .status,
      ).toBe(401);
      expect(
        (await app.request(url, { method, headers: { Authorization: "Bearer guest" } }, env))
          .status,
      ).toBe(403);
      expect((await app.request(url, { method }, {})).status).toBe(503);
    }
    // A request that assigns tags is refused the same way, before validation or storage.
    const assignment = JSON.stringify({ action: "setTags", tagIds: [id], tagRevision: 0 });
    for (const [token, expected] of [
      ["", 401],
      ["invalid", 401],
      ["guest", 403],
    ] as const) {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      expect(
        (
          await app.request(
            `/api/habits/${id}`,
            { method: "PATCH", headers, body: assignment },
            env,
          )
        ).status,
      ).toBe(expected);
      expect(
        (
          await app.request(
            "/api/habits",
            {
              method: "POST",
              headers,
              body: JSON.stringify({ name: "Read", type: "boolean", tagIds: [id] }),
            },
            env,
          )
        ).status,
      ).toBe(expected);
    }
    expect(open).not.toHaveBeenCalled();
  });

  it("fails closed when timezone or storage configuration is unavailable", async () => {
    const { app, open, request } = fixture();
    expect(
      (
        await app.request(
          "/api/habits",
          {
            headers: { Authorization: "Bearer owner" },
          },
          { ...env, OWNER_TIME_ZONE: "invalid" },
        )
      ).status,
    ).toBe(503);
    expect(open).not.toHaveBeenCalled();
    open.mockRejectedValueOnce(new Error("internal storage details"));
    const response = await request("GET");
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "Habit storage unavailable" });
  });

  it("creates and saves on the owner date and returns persisted values", async () => {
    const { request } = fixture();
    expect((await request("POST", "", "{")).status).toBe(400);
    expect((await request("POST", "", JSON.stringify({ name: " ", type: "boolean" }))).status).toBe(
      400,
    );
    const created = await request("POST", "", JSON.stringify({ name: " Read ", type: "boolean" }));
    expect(created.status).toBe(201);
    const habit = await created.json<{ id: string }>();
    expect(habit).toMatchObject({ name: "Read", startDate: date });
    const path = `/${habit.id}/entries/`;
    expect((await request("PUT", path + "2026-12-08", '{"value":true}')).status).toBe(400);
    expect((await request("PUT", path + "2026-12-06", '{"value":true}')).status).toBe(400);
    expect((await request("PUT", path + "2026-02-30", '{"value":true}')).status).toBe(400);
    expect((await request("PUT", path + date, '{"value":0}')).status).toBe(400);
    const saved = await request("PUT", path + date, '{"value":true}');
    expect(saved.status).toBe(200);
    const list = await request("GET");
    expect(list.headers.get("Cache-Control")).toBe("no-store");
    expect(await list.json()).toEqual({
      today: date,
      timeZone: "Asia/Kolkata",
      habits: [habit],
      todayEntries: [{ habitId: habit.id, date, value: true, type: "boolean", complete: true }],
    });
  });

  it("returns an inclusive, ordered history and clears a date repeatedly", async () => {
    const { request, setNow } = fixture();
    const earlier = "2026-12-06";
    const range = `?from=${earlier}&to=${date}`;
    expect((await request("GET", `/${id}/entries${range}`)).status).toBe(404);
    expect((await request("DELETE", `/${id}/entries/${date}`)).status).toBe(404);
    setNow("2026-12-06T12:00:00Z");
    const created = await request("POST", "", '{"name":"Walk","type":"quantity","target":5000}');
    const habit = await created.json<{ id: string }>();
    setNow("2026-12-06T20:00:00Z");
    const path = `/${habit.id}/entries`;
    expect((await request("PUT", `${path}/${date}`, '{"value":5000}')).status).toBe(200);
    expect((await request("PUT", `${path}/${earlier}`, '{"value":0}')).status).toBe(200);
    expect((await request("GET", `${path}?from=${date}&to=${earlier}`)).status).toBe(400);
    const history = await request("GET", path + range);
    expect(history.status).toBe(200);
    expect(await history.json()).toEqual({
      entries: [
        {
          habitId: habit.id,
          date: earlier,
          type: "quantity",
          value: 0,
          target: 5000,
          complete: false,
        },
        { habitId: habit.id, date, type: "quantity", value: 5000, target: 5000, complete: true },
      ],
    });
    expect((await request("DELETE", `${path}/${earlier}`)).status).toBe(204);
    expect((await request("DELETE", `${path}/${earlier}`)).status).toBe(204);
    expect(await (await request("GET", `${path}?from=${earlier}&to=${earlier}`)).json()).toEqual({
      entries: [],
    });
  });

  it("uses the latest same-day target edit on the following date and preserves earlier scoring", async () => {
    const { request, setNow } = fixture();
    setNow("2026-12-06T12:00:00Z");
    const created = await request("POST", "", '{"name":"Walk","type":"quantity","target":5000}');
    const habit = await created.json<{ id: string }>();
    const path = `/${habit.id}`;
    setNow("2026-12-06T20:00:00Z");
    expect((await request("PUT", `${path}/entries/${date}`, '{"value":4500}')).status).toBe(200);
    expect((await request("PATCH", path, '{"action":"setTarget","target":4600}')).status).toBe(200);
    const changed = await request("PATCH", path, '{"action":"setTarget","target":4000}');
    expect(await changed.json()).toMatchObject({
      target: 5000,
      pendingTarget: { target: 4000, effectiveDate: "2026-12-08" },
    });
    setNow("2026-12-07T20:00:00Z");
    for (const [entryDate, target, complete] of [
      ["2026-12-06", 5000, false],
      ["2026-12-07", 5000, false],
      ["2026-12-08", 4000, true],
    ] as const) {
      const response = await request("PUT", `${path}/entries/${entryDate}`, '{"value":4500}');
      expect(await response.json()).toMatchObject({ date: entryDate, target, complete });
    }
    const history = await request("GET", `${path}/entries?from=2026-12-06&to=2026-12-08`);
    expect(await history.json()).toMatchObject({
      entries: [
        { date: "2026-12-06", target: 5000, complete: false },
        { date: "2026-12-07", target: 5000, complete: false },
        { date: "2026-12-08", target: 4000, complete: true },
      ],
    });
  });

  it("keeps archived history editable through the original archive date", async () => {
    const { request, setNow } = fixture();
    const created = await request("POST", "", '{"name":"Walk","type":"quantity","target":5000}');
    const habit = await created.json<{ id: string }>();
    const path = `/${habit.id}`;
    expect((await request("PUT", `${path}/entries/${date}`, '{"value":5000}')).status).toBe(200);
    expect(await (await request("PATCH", path, '{"action":"archive"}')).json()).toMatchObject({
      archivedDate: date,
    });
    expect(await (await request("GET")).json()).toMatchObject({
      habits: [{ archivedDate: date }],
      todayEntries: [],
    });
    setNow("2026-12-07T20:00:00Z");
    expect(await (await request("PATCH", path, '{"action":"archive"}')).json()).toMatchObject({
      archivedDate: date,
    });
    expect((await request("PATCH", path, '{"action":"setTarget","target":3500}')).status).toBe(409);
    expect((await request("PUT", `${path}/entries/2026-12-08`, '{"value":5000}')).status).toBe(400);
    expect((await request("DELETE", `${path}/entries/2026-12-08`)).status).toBe(400);
    expect(
      await (await request("GET", `${path}/entries?from=${date}&to=${date}`)).json(),
    ).toMatchObject({
      entries: [{ date, value: 5000, complete: true }],
    });
    expect((await request("PUT", `${path}/entries/${date}`, '{"value":0}')).status).toBe(200);
    expect((await request("DELETE", `${path}/entries/${date}`)).status).toBe(204);
  });

  it("assigns only tags in the owner's catalog and guards the set with its own revision", async () => {
    const { request, firestore } = fixture();
    const seed = (owner: string, n: number) => {
      const name = `${firestore.db.documents}${tagCatalogPath(owner)}/tags/${tag(n)}`;
      firestore.data.set(name, {
        name,
        fields: { name: { stringValue: `tag ${n}` }, color: { stringValue: "#123456" } },
      });
    };
    seed("owner", 0);
    // The second tag exists only in another owner's catalog, so it is as unavailable as an unknown ID.
    seed("guest", 1);
    const work = tag(0);
    for (const tagIds of [[work, tag(8)], [tag(1)]]) {
      const response = await request(
        "POST",
        "",
        JSON.stringify({ name: "Read", type: "boolean", tagIds }),
      );
      expect(response.status).toBe(400);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(await response.json()).toEqual(tagAssignmentResponse);
    }
    // Malformed selections are ordinary invalid input. None of the above wrote anything.
    for (const body of [
      { name: "Read", type: "boolean", tagIds: [work, work] },
      { name: "Read", type: "boolean", tagIds: [work, work.toUpperCase()] },
      { name: "Read", type: "boolean", tagIds: "work" },
      { name: "Read", type: "boolean", tagIds: [0, 1, 2, 3, 4, 5].map(tag) },
    ]) {
      const response = await request("POST", "", JSON.stringify(body));
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "Invalid habit input" });
    }
    expect(await (await request("GET")).json()).toMatchObject({ habits: [] });

    // UUID letters are case-insensitive: the same tag is assigned either way.
    const created = await request(
      "POST",
      "",
      JSON.stringify({ name: " Read ", type: "boolean", tagIds: [work.toUpperCase()] }),
    );
    const habit = await created.json<{ id: string }>();
    expect(habit).toMatchObject({ tagIds: [work], tagRevision: 0 });
    const path = `/${habit.id}`;

    // A failed catalog read is a service error for any operation that must resolve tags.
    const original = firestore.db.request.bind(firestore.db);
    firestore.db.request = (route, body) => {
      const names = z.object({ documents: z.array(z.string()) }).safeParse(body);
      return names.success && names.data.documents.some((name) => name.includes("/tagCatalogs/"))
        ? Promise.reject(new FirestoreError("UNAVAILABLE"))
        : original(route, body);
    };
    for (const [method, route, body] of [
      ["GET", "", undefined],
      ["PATCH", path, '{"action":"archive"}'],
    ] as const) {
      const response = await request(method, route, body);
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: "Habit storage unavailable" });
    }
    firestore.db.request = original;
    expect(await (await request("GET")).json()).toMatchObject({
      habits: [{ archivedDate: null, tagIds: [work] }],
    });

    // A stale or missing tag revision changes nothing; the current one replaces the whole set.
    const stale = await request(
      "PATCH",
      path,
      JSON.stringify({ action: "setTags", tagIds: [], tagRevision: 7 }),
    );
    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({ error: expect.stringContaining("another save") });
    expect((await request("PATCH", path, '{"action":"setTags","tagIds":[]}')).status).toBe(400);
    expect(
      await (
        await request(
          "PATCH",
          path,
          JSON.stringify({ action: "setTags", tagIds: [], tagRevision: 0 }),
        )
      ).json(),
    ).toMatchObject({ tagIds: [], tagRevision: 1 });
    // The catalog is checked again on every edit, and a refusal leaves the saved set alone.
    const refused = await request(
      "PATCH",
      path,
      JSON.stringify({ action: "setTags", tagIds: [tag(8)], tagRevision: 1 }),
    );
    expect(refused.status).toBe(400);
    expect(await refused.json()).toEqual(tagAssignmentResponse);
    expect(await (await request("GET")).json()).toMatchObject({
      habits: [{ tagIds: [], tagRevision: 1 }],
      todayEntries: [],
    });
  });
});
