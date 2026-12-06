import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { createHabitRoutes } from "../src/habits/habit-routes";
import { createHabitRepository } from "../src/habits/habit-repository";
import { memoryFirestore } from "./memory-firestore";

const env = {
  FIREBASE_PROJECT_ID: "demo-addat",
  ALLOWED_FIREBASE_UID: "owner",
  OWNER_TIME_ZONE: "Asia/Kolkata",
};
const id = "550e8400-e29b-41d4-a716-446655440000";
const date = "2026-12-07";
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
        return { sub: token };
      },
      open,
      () => now,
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
});
