import { expect, it, vi } from "vitest";
import { createPlannerRoutes } from "../src/planner/planner-routes";
import { memoryFirestore } from "./memory-firestore";
const env = {
  ALLOWED_FIREBASE_UID: "owner",
  FIREBASE_PROJECT_ID: "demo-addat",
  OWNER_TIME_ZONE: "Asia/Kolkata",
};
const date = "2026-12-28",
  id = crypto.randomUUID();
const task = "/tasks/" + id,
  template = "/templates/" + id;
const routes = [
  ["GET", "/week"],
  ["PATCH", "/weeks/" + date],
  ["PUT", task],
  ["DELETE", task],
  ["PUT", template],
  ["PATCH", template],
  ["PUT", template + "/occurrences/" + date],
] as const;
function fixture() {
  const { db } = memoryFirestore();
  const open = vi.fn(async () => db);
  const app = createPlannerRoutes(
    async (sub) => ({ sub }),
    open,
    () => new Date("2026-12-27T22:00:00Z"),
  );
  function request(
    method: string,
    path: string,
    value?: object,
    user = "owner",
    zone = env.OWNER_TIME_ZONE,
  ) {
    return app.request(
      "/planner" + path,
      {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(user ? { Authorization: "Bearer " + user } : {}),
        },
        ...(value ? { body: JSON.stringify(value) } : {}),
      },
      { ...env, OWNER_TIME_ZONE: zone },
    );
  }
  return { request, open };
}
it.each(routes)("protects %s %s before storage", async (method, path) => {
  const { request, open } = fixture();
  for (const [user, expected] of [
    ["", 401],
    ["other", 403],
  ] as const) {
    const response = await request(method, path, undefined, user);
    expect(response.status).toBe(expected);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  }
  expect((await request(method, path, undefined, "owner", "bad")).status).toBe(503);
  expect(open).not.toHaveBeenCalled();
});
it("uses the API date, persists writes and classifies failures", async () => {
  const { request, open } = fixture();
  expect(await (await request("GET", "/week")).json()).toMatchObject({ today: date, monday: date });
  expect((await request("PATCH", "/weeks/" + date, { revision: 0, notes: "n" })).status).toBe(200);
  const save = { revision: 0, date, title: "Walk", done: false };
  expect((await request("PUT", task, save)).status).toBe(201);
  expect((await request("PUT", task, save)).status).toBe(409);
  expect(
    (await request("PUT", template, { revision: 0, title: "Run", weekday: 1, start: date })).status,
  ).toBe(201);
  expect(
    (
      await request("PUT", template + "/occurrences/" + date, {
        revision: 0,
        templateRevision: 1,
        action: "complete",
        done: true,
      })
    ).status,
  ).toBe(200);
  expect((await request("PATCH", template, { revision: 1, date, action: "stop" })).status).toBe(
    200,
  );
  expect((await request("DELETE", task + "?revision=1")).status).toBe(204);
  expect(await (await request("GET", "/week?date=2027-01-01")).json()).toMatchObject({
    text: { notes: "n" },
    tasks: [{ title: "Run", done: true, templateId: null }],
  });
  expect((await request("GET", "/week?date=2027-02-29")).status).toBe(400);
  expect((await request("DELETE", "/tasks/" + crypto.randomUUID() + "?revision=1")).status).toBe(
    404,
  );
  open.mockRejectedValueOnce(Error("secret"));
  const response = await request("GET", "/week");
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("secret");
});
