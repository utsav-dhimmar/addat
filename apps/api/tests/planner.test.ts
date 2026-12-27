import { expect, it, vi } from "vitest";
import { z } from "@hono/zod-openapi";
import { createPlannerRoutes } from "../src/planner/planner-routes";
import { milestoneYearSchema } from "@repo/schemas/milestone";
import { firestoreOwnerKey } from "../src/firestore";
import type { FirestoreDocument } from "../src/firestore.types";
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
  ["GET", "/milestones", undefined],
  ["PUT", "/milestones/" + id, { goal: true, tagIds: [id] }],
  ["DELETE", "/milestones/" + id, undefined],
  ["GET", "/week", undefined],
  ["PATCH", "/weeks/" + date, { revision: 0, focus: "f" }],
  ["PUT", task, { title: "Walk", date, done: false, revision: 0, tagIds: [id] }],
  ["DELETE", task, undefined],
  ["PUT", template, { revision: 0, title: "Run", weekday: 1, start: date, tagIds: [id] }],
  ["PATCH", template, { revision: 0, date, action: "setTags", tagIds: [id] }],
  [
    "PUT",
    template + "/occurrences/" + date,
    { revision: 0, templateRevision: 0, action: "setTags", tagIds: [id] },
  ],
] as const;
function fixture(instant = "2026-12-27T22:00:00Z", config = env) {
  const { db, data } = memoryFirestore();
  const open = vi.fn(async () => db);
  const app = createPlannerRoutes(
    async (sub) => ({ sub, auth_time: 0 }),
    open,
    () => new Date(instant),
    async () => undefined,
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
      { ...config, OWNER_TIME_ZONE: zone },
    );
  }
  return { request, open, data, prefix: db.documents };
}
it.each(routes)("protects %s %s before storage", async (method, path, body) => {
  const { request, open } = fixture();
  for (const [user, expected] of [
    ["", 401],
    ["other", 403],
  ] as const) {
    const response = await request(method, path, body, user);
    expect(response.status).toBe(expected);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  }
  expect((await request(method, path, body, "owner", "bad")).status).toBe(503);
  expect(open).not.toHaveBeenCalled();
  const missing = fixture(undefined, { ...env, FIREBASE_PROJECT_ID: "" });
  expect((await missing.request(method, path)).status).toBe(503);
  expect(missing.open).not.toHaveBeenCalled();
});
const milestone = "/milestones/" + id;
const goal = { year: "2027", title: "Race", notes: "", targetDate: null, done: false, revision: 0 };
it("keeps calendar years independent of the current ISO week and validates replacements", async () => {
  const { request } = fixture("2026-12-31T20:00:00Z");
  const year = () => request("GET", "/milestones");
  expect(await (await year()).json()).toMatchObject({
    today: "2027-01-01",
    year: "2027",
    milestones: [],
  });
  expect(await (await request("GET", "/week")).json()).toMatchObject({ monday: "2026-12-28" });
  expect((await request("GET", "/milestones?year=27")).status).toBe(400);
  expect((await request("DELETE", milestone + "?revision=1")).status).toBe(404);
  for (const extra of [{ targetDate: "2028-01-01" }, { year: "0099" }, { ownerId: "x" }])
    expect((await request("PUT", milestone, { ...goal, ...extra })).status).toBe(400);
  expect((await request("PUT", milestone, goal)).status).toBe(201);
  expect((await request("PUT", milestone, goal)).status).toBe(409);
  expect(await (await year()).json()).toMatchObject({ milestones: [{ id, revision: 1 }] });
  const moved = await request("PUT", milestone, { ...goal, year: "2028", revision: 1 });
  expect(moved.status).toBe(200);
  expect(await moved.json()).toEqual({ revision: 2 });
  expect(await (await year()).json()).toMatchObject({ milestones: [] });
  expect(await (await request("GET", "/milestones?year=2028")).json()).toMatchObject({
    milestones: [{ id, revision: 2 }],
  });
  expect((await request("DELETE", milestone + "?revision=0")).status).toBe(400);
  const removed = await request("DELETE", milestone + "?revision=2");
  expect(removed.status).toBe(204);
  expect(await removed.text()).toBe("");
  expect((await request("PUT", milestone, goal)).status).toBe(409);
});
it("returns safe service errors on every milestone endpoint", async () => {
  const { request, open } = fixture();
  open.mockRejectedValue(Error("secret"));
  for (const response of [
    await request("GET", "/milestones"),
    await request("PUT", milestone, goal),
    await request("DELETE", milestone + "?revision=1"),
  ]) {
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).not.toContain("secret");
  }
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

/** Catalog documents for the owner, seeded the way the tag repository stores them. */
function seed(
  firestore: { data: Map<string, FirestoreDocument>; prefix: string },
  ...ids: string[]
) {
  for (const tagId of ids) {
    const name = `${firestore.prefix}/tagCatalogs/${firestoreOwnerKey("owner")}/tags/${tagId}`;
    firestore.data.set(name, {
      name,
      fields: { name: { stringValue: tagId }, color: { stringValue: "#123456" } },
    });
  }
}
const invalid = { error: "Invalid planner input" };
const changed = { error: "The plan has changed. Review the latest version." };
const unavailable = {
  error: "A selected tag is no longer in your catalog. Refresh your tags and review the selection.",
  field: "tagIds",
};
const ids = z.array(z.string());
/** Fields this test does not read. Listed so the strict objects still reject anything else. */
const other = z.unknown();
/** A week's rows and schedules. Strict, so storage-only data such as detached schedules fails. */
const weekSchema = z.object({
  templates: z.array(
    z
      .object({
        id: z.string(),
        revision: z.number(),
        weekday: other,
        start: other,
        stop: other,
        titles: other,
        tags: z.array(z.object({ date: z.string(), tagIds: ids })),
      })
      .strict(),
  ),
  tasks: z.array(
    z
      .object({
        id: z.string(),
        revision: other,
        title: z.string(),
        date: other,
        done: z.boolean(),
        templateId: z.string().nullable(),
        templateRevision: other,
        skipped: other,
        tagIds: ids,
        tagOverride: z.boolean(),
      })
      .strict(),
  ),
});
/** The task row with this exact ID, as a one-off or as the occurrence of a template date. */
const row = (plan: z.infer<typeof weekSchema>, key: string) => plan.tasks.find((t) => t.id === key);

it("assigns only catalog tags to tasks, templates and single dates", async () => {
  const { request, data, prefix } = fixture();
  const firestore = { data, prefix };
  const work = crypto.randomUUID(),
    learning = crypto.randomUUID(),
    stranger = crypto.randomUUID();
  seed(firestore, work);
  const week = async (d?: string) =>
    weekSchema.parse(await (await request("GET", "/week" + (d ? "?date=" + d : ""))).json());
  const own = (action: string, extra: object, revision = 0, templateRevision = 2) =>
    request("PUT", template + "/occurrences/" + date, {
      revision,
      templateRevision,
      action,
      ...extra,
    });

  // Creation takes an optional selection. A malformed one is invalid input; an unavailable one names the field.
  const create = { revision: 0, title: "Run", weekday: 1, start: date, tagIds: [work] };
  for (const tagIds of [[work, work], Array.from({ length: 6 }, () => crypto.randomUUID())])
    expect(await (await request("PUT", template, { ...create, tagIds })).json()).toEqual(invalid);
  expect(await (await request("PUT", template, { ...create, tagIds: [stranger] })).json()).toEqual(
    unavailable,
  );
  expect((await week()).templates).toEqual([]);
  expect((await request("PUT", template, create)).status).toBe(201);
  expect((await week()).templates[0]).toMatchObject({ tags: [{ date, tagIds: [work] }] });

  // A template change needs a matching date covered today or later, and a catalog tag.
  const setTags = { revision: 1, action: "setTags", tagIds: [learning] };
  for (const d of ["2026-12-21", "2026-12-29"])
    expect(await (await request("PATCH", template, { ...setTags, date: d })).json()).toEqual(
      invalid,
    );
  expect(
    await (await request("PATCH", template, { ...setTags, date: "2027-01-04" })).json(),
  ).toEqual(unavailable);
  expect((await week()).templates[0]).toMatchObject({
    revision: 1,
    tags: [{ date, tagIds: [work] }],
  });
  seed(firestore, learning);
  expect((await request("PATCH", template, { ...setTags, date: "2027-01-04" })).status).toBe(200);
  for (const bad of [
    { revision: 2, date, action: "setTags" },
    { revision: 2, date, action: "stop", tagIds: [] },
    { revision: 2, date, action: "delete" },
  ])
    expect(await (await request("PATCH", template, bad)).json()).toEqual(invalid);

  // A single date must be covered, must quote both revisions, and must be open and unskipped.
  const change = { revision: 0, templateRevision: 2, action: "setTags", tagIds: [work] };
  for (const d of ["2026-12-21", "2026-12-29"])
    expect((await request("PUT", template + "/occurrences/" + d, change)).status).toBe(400);
  const stale = await request("PUT", template + "/occurrences/" + date, {
    ...change,
    templateRevision: 1,
  });
  expect(stale.status).toBe(409);
  expect(await stale.json()).toEqual(changed);
  expect(await (await own("setTags", { tagIds: [stranger] })).json()).toEqual(unavailable);
  expect((await own("setTags", { tagIds: [] })).status).toBe(200);
  expect(row(await week(), id + "_" + date)).toMatchObject({
    title: "Run",
    tagIds: [],
    tagOverride: true,
    templateId: id,
  });

  // Completing freezes the tags in effect until the date is reopened.
  expect((await own("complete", { done: true }, 1)).status).toBe(200);
  for (const action of ["setTags", "resetTags"])
    expect((await own(action, action === "setTags" ? { tagIds: [work] } : {}, 2)).status).toBe(400);
  expect(row(await week(), id + "_" + date)).toMatchObject({
    done: true,
    tagIds: [],
    tagOverride: true,
  });
  expect((await own("complete", { done: false }, 2)).status).toBe(200);
  // Resetting returns the date to its template tags; later dates follow the later change.
  expect((await own("resetTags", {}, 3)).status).toBe(200);
  expect(row(await week(), id + "_" + date)).toMatchObject({
    title: "Run",
    tagIds: [work],
    tagOverride: false,
  });
  expect(row(await week("2027-01-04"), id + "_2027-01-04")).toMatchObject({
    tagIds: [learning],
    tagOverride: false,
  });
  expect((await own("setTags", { tagIds: [work] }, 3)).status).toBe(409);

  // A one-off keeps a saved selection when it is omitted and clears it with an empty array.
  const save = { revision: 0, date, title: "Walk", done: false, tagIds: [work, learning] };
  expect(await (await request("PUT", task, { ...save, tagIds: [stranger] })).json()).toEqual(
    unavailable,
  );
  expect((await request("PUT", task, save)).status).toBe(201);
  expect((await request("PUT", task, { ...save, revision: 1, done: true })).status).toBe(200);
  expect(row(await week(), id)).toMatchObject({
    title: "Walk",
    done: true,
    tagIds: [work, learning],
    tagOverride: false,
    templateId: null,
  });
  expect((await request("PUT", task, { ...save, revision: 2, tagIds: [] })).status).toBe(200);
  expect(row(await week(), id)).toMatchObject({ tagIds: [] });
  expect((await week()).templates[0]).toMatchObject({
    revision: 2,
    tags: [
      { date, tagIds: [work] },
      { date: "2027-01-04", tagIds: [learning] },
    ],
  });
});

it("assigns only catalog tags to milestones and refuses a mixed move", async () => {
  // The owner's year is 2027, the year the fixture goal belongs to.
  const { request, data, prefix } = fixture("2026-12-31T20:00:00Z");
  const work = crypto.randomUUID(),
    stranger = crypto.randomUUID();
  seed({ data, prefix }, work);
  const year = async () =>
    milestoneYearSchema.parse(await (await request("GET", "/milestones")).json());
  const save = { ...goal, tagIds: [work] };
  expect(await (await request("PUT", milestone, { ...save, tagIds: [stranger] })).json()).toEqual(
    unavailable,
  );
  expect((await year()).milestones).toEqual([]);
  expect((await request("PUT", milestone, save)).status).toBe(201);
  expect((await year()).milestones).toMatchObject([{ id, tagIds: [work] }]);
  // A move carries the selection as it is. Changing it in the same request is a mixed edit.
  expect(
    (await request("PUT", milestone, { ...save, year: "2029", revision: 1, tagIds: [] })).status,
  ).toBe(400);
  // A toggle that omits the tags keeps them; an empty array clears them.
  expect((await request("PUT", milestone, { ...goal, done: true, revision: 1 })).status).toBe(200);
  expect((await year()).milestones).toMatchObject([{ done: true, tagIds: [work] }]);
  expect(
    (await request("PUT", milestone, { ...goal, done: true, revision: 2, tagIds: [] })).status,
  ).toBe(200);
  expect((await year()).milestones).toMatchObject([{ tagIds: [] }]);
  // A missing item and an older revision change nothing.
  expect((await request("PUT", "/milestones/" + stranger, { ...save, revision: 1 })).status).toBe(
    404,
  );
  expect((await request("PUT", milestone, { ...save, revision: 1 })).status).toBe(409);
  expect((await year()).milestones).toMatchObject([{ revision: 3, tagIds: [] }]);
});
