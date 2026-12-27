import { describe, expect, it, vi } from "vitest";
import { z } from "@hono/zod-openapi";
import { FirestoreError, firestoreOwnerKey } from "../src/firestore";
import { plannerRepository } from "../src/planner/planner-repository";
import { TagAssignmentError } from "../src/tags/tag-lookup";
import { deferred } from "./deferred";
import { memoryFirestore } from "./memory-firestore";
const date = "2026-12-28",
  today = () => date,
  id = crypto.randomUUID();
const task = {
  kind: "task" as const,
  id,
  value: { title: "Check", date, done: false, revision: 0 },
};
const create = {
  kind: "create" as const,
  id,
  value: { title: "Review", weekday: 1, start: date, revision: 0 as const },
};
const complete = {
  kind: "occurrence" as const,
  id,
  date,
  value: { action: "complete" as const, revision: 0, templateRevision: 1, done: true },
};
const stop = {
  kind: "schedule" as const,
  id,
  value: { action: "stop" as const, revision: 1, date },
};
function setup() {
  const memory = memoryFirestore();
  const repo = plannerRepository(memory.db, "owner");
  return {
    ...memory,
    read: (day = date) => repo.read(day, date, "UTC"),
    write: (w: Parameters<typeof repo.write>[0]) => repo.write(w, today),
  };
}
it("reads one snapshot in owner scope, releases failures, never materializes weeks", async () => {
  const { db, data, read, requests, write } = setup();
  const spy = vi.spyOn(db, "request");
  expect((await read()).text.focus).toBe("");
  expect(data.size).toBe(0);
  expect(spy.mock.calls.slice(1, 4).map((c) => c[1])).toMatchObject([
    { transaction: "1" },
    { transaction: "1" },
    { transaction: "1" },
  ]);
  expect(JSON.stringify(spy.mock.calls[3])).toContain("2027-01-03");
  expect(requests).not.toContain(":commit");
  await write(create);
  expect((await plannerRepository(db, "another").read(date, date, "UTC")).tasks).toEqual([]);
  for (const doc of data.values()) doc.fields = {};
  await expect(read()).rejects.toThrow();
  expect(requests.at(-1)).toBe(":rollback");
});
it("starts all independent reads and releases their transaction after the last one settles", async () => {
  const { db, read, requests } = setup();
  const lookup = deferred<void>();
  const queries = deferred<void>();
  const failure = new FirestoreError("UNAVAILABLE");
  const request = db.request.bind(db);
  const spy = vi.spyOn(db, "request").mockImplementation(async (path, body) => {
    if (path === ":batchGet") {
      await lookup.promise;
      throw failure;
    }
    if (path.endsWith(":runQuery")) await queries.promise;
    return request(path, body);
  });

  const rejected = expect(read()).rejects.toBe(failure);
  try {
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(4));
    expect(spy.mock.calls.slice(1).map(([, body]) => body)).toMatchObject([
      { transaction: "1" },
      { transaction: "1" },
      { transaction: "1" },
    ]);
    lookup.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(requests).not.toContain(":rollback");
  } finally {
    lookup.resolve();
    queries.resolve();
    await rejected;
  }
  expect(requests.at(-1)).toBe(":rollback");
});
it("clears fields independently and prevents stale writes, duplicate tasks and resurrection", async () => {
  const { read, write, failNextCommit } = setup();
  await write({ kind: "text", id: date, value: { revision: 0, notes: "n", focus: "f" } });
  await write({ kind: "text", id: date, value: { revision: 1, focus: "" } });
  expect((await read()).text).toMatchObject({ notes: "n", focus: "" });
  failNextCommit();
  await write(task);
  await expect(write(task)).rejects.toMatchObject({ status: 409 });
  const next = "2027-01-04";
  await write({ ...task, value: { ...task.value, revision: 1, date: next } });
  expect((await read()).tasks).toEqual([]);
  expect((await read(next)).tasks).toHaveLength(1);
  await write({ kind: "delete", id, value: { revision: "2" } });
  await expect(write(task)).rejects.toMatchObject({ status: 409 });
});
it("validates dates and reserved IDs and rejects completion after a stop", async () => {
  const { write, read } = setup();
  await expect(
    write({ ...create, value: { ...create.value, start: "2026-12-21" } }),
  ).rejects.toMatchObject({ status: 400 });
  await expect(write({ ...task, id: id + "_" + date })).rejects.toMatchObject({ status: 404 });
  await write(create);
  await write(stop);
  await expect(write(complete)).rejects.toMatchObject({ status: 409 });
  expect((await read()).tasks).toHaveLength(0);
});
it("keeps a prior completion without scanning and allows independent edits", async () => {
  const { write, read, requests } = setup();
  await write(create);
  await write(complete);
  await expect(write(complete)).rejects.toMatchObject({ status: 409 });
  await write(stop);
  expect(requests.some((p) => p.endsWith(":runQuery"))).toBe(false);
  const key = id + "_" + date;
  expect((await read()).tasks).toMatchObject([{ id: key, done: true, templateId: null }]);
  const next = "2027-01-04";
  await write({
    ...task,
    id: key,
    value: { ...task.value, templateRevision: 2, date: next, revision: 1 },
  });
  expect((await read()).tasks).toEqual([]);
  expect((await read(next)).tasks).toMatchObject([{ done: false, title: "Check" }]);
  await write({ kind: "delete", id: key, value: { revision: "2" } });
  expect((await read(next)).tasks).toEqual([]);
});

const tag = (n: number) => `0b6aa72a-2d63-4c02-8a2c-6a5f420ee49${n}`;
const work = tag(0),
  learning = tag(1),
  personal = tag(2),
  gone = tag(3);
const tagName = (owner: string, tagId: string) =>
  `projects/demo-addat/databases/(default)/documents/tagCatalogs/${firestoreOwnerKey(owner)}/tags/${tagId}`;
const next = "2027-01-04",
  later = "2027-01-11";
const templateId = crypto.randomUUID();
const created = {
  kind: "create" as const,
  id: templateId,
  value: { title: "Review", weekday: 1, start: date, revision: 0 as const, tagIds: [work] },
};
const defaults = (d: string, tagIds: string[], revision: number) => ({
  kind: "schedule" as const,
  id: templateId,
  value: { action: "setTags" as const, revision, date: d, tagIds },
});
const own = (d: string, tagIds: string[], revision = 0, templateRevision = 2) => ({
  kind: "occurrence" as const,
  id: templateId,
  date: d,
  value: { action: "setTags" as const, revision, templateRevision, tagIds },
});

/** A planner whose owner has a catalog; one other owner has a tag of their own. */
function tagged() {
  const memory = memoryFirestore();
  for (const [owner, ids] of [
    ["owner", [work, learning, personal, gone]],
    ["someone", [tag(9)]],
  ] as const)
    for (const tagId of ids) {
      const name = tagName(owner, tagId);
      memory.data.set(name, {
        name,
        fields: { name: { stringValue: tagId }, color: { stringValue: "#123456" } },
      });
    }
  const repo = plannerRepository(memory.db, "owner");
  return {
    ...memory,
    repo,
    read: (day = date) => repo.read(day, date, "UTC"),
    write: (w: Parameters<typeof repo.write>[0]) => repo.write(w, today),
    /** Decoded JSON of one stored planner record, as a later read would see it. */
    doc: (collection: string, key: string): unknown => {
      const found = memory.data.get(
        `${memory.db.documents}/planners/${firestoreOwnerKey("owner")}/${collection}/${key}`,
      );
      return found ? JSON.parse(String(found.fields.data?.stringValue)) : undefined;
    },
    stored: () => [...memory.data.keys()].filter((key) => key.includes("/planners/")).length,
  };
}
const row = (plan: Promise<{ tasks: { id: string }[] }>, key: string) =>
  plan.then((week) => week.tasks.find((t) => t.id === key));

describe("planner assignments", () => {
  it("validates every supplied selection inside the write transaction", async () => {
    const { db, data, write, read, doc, stored, failNextCommit } = tagged();
    await write(created);
    expect((await read()).templates[0]).toMatchObject({
      id: templateId,
      tags: [{ date, tagIds: [work] }],
    });
    expect((await read()).templates[0]).not.toHaveProperty("detached");

    // A tag that is missing or belongs to another owner rejects the whole write.
    for (const unavailable of [tag(8), tag(9)])
      await expect(write(defaults(next, [unavailable], 1))).rejects.toBeInstanceOf(
        TagAssignmentError,
      );
    expect(doc("templates", templateId)).toMatchObject({
      revision: 1,
      tags: [{ date, tagIds: [work] }],
    });

    // A retried transaction reads the catalog again: a tag deleted during the conflict is caught.
    const request = db.request.bind(db);
    let first = true;
    vi.spyOn(db, "request").mockImplementation(async (path, body) => {
      if (path === ":commit" && first) {
        first = false;
        data.delete(tagName("owner", personal));
      }
      return request(path, body);
    });
    failNextCommit();
    await expect(write(defaults(next, [personal], 1))).rejects.toBeInstanceOf(TagAssignmentError);
    expect(doc("templates", templateId)).toMatchObject({ revision: 1 });

    // One-off tasks and template creation validate the same way.
    const fresh = crypto.randomUUID();
    await expect(
      write({
        kind: "task",
        id: fresh,
        value: { title: "a", date, done: false, revision: 0, tagIds: [tag(8)] },
      }),
    ).rejects.toBeInstanceOf(TagAssignmentError);
    await expect(
      write({ ...created, id: fresh, value: { ...created.value, tagIds: [tag(8)] } }),
    ).rejects.toBeInstanceOf(TagAssignmentError);
    expect(stored()).toBe(1);
  });

  it("never materializes future tasks and checks both revisions for one date", async () => {
    const { write, read, stored } = tagged();
    await write(created);
    await write(defaults(next, [learning], 1));
    expect(stored()).toBe(1);
    await expect(
      write({ ...own(later, [work]), value: { ...own(later, [work]).value, templateRevision: 1 } }),
    ).rejects.toMatchObject({ status: 409 });
    await write(own(later, [work]));
    expect(stored()).toBe(2);
    // The same request twice is a stale write on either revision.
    await expect(write(own(later, [work]))).rejects.toMatchObject({ status: 409 });
    await expect(write(own(later, [work], 1, 1))).rejects.toMatchObject({ status: 409 });
    // A template change leaves the individual selection in place and still reports it.
    await write(defaults(next, [personal], 2));
    expect(await row(read(later), templateId + "_" + later)).toMatchObject({
      tagIds: [work],
      tagOverride: true,
      templateRevision: 3,
    });
    expect(await row(read(next), templateId + "_" + next)).toMatchObject({
      tagIds: [personal],
      tagOverride: false,
    });
    for (const week of ["2027-01-25", "2027-06-01", "2028-02-07"]) await read(week);
    expect(stored()).toBe(2);
  });

  it("freezes the tags a completed date showed and reads the catalog in the week's transaction", async () => {
    const { db, write, read } = tagged();
    await write(created);
    await write(defaults(next, [learning], 1));
    const finish = (done: boolean, revision: number, templateRevision: number) => ({
      kind: "occurrence" as const,
      id: templateId,
      date: next,
      value: { action: "complete" as const, revision, templateRevision, done },
    });
    await write(finish(true, 0, 2));
    // Changing the defaults cannot alter a completed date, and it rejects direct retagging.
    await write(defaults(next, [personal], 2));
    expect(await row(read(next), templateId + "_" + next)).toMatchObject({
      done: true,
      tagIds: [learning],
      tagOverride: false,
    });
    for (const action of ["setTags", "resetTags"] as const)
      await expect(
        write({
          kind: "occurrence",
          id: templateId,
          date: next,
          value:
            action === "setTags"
              ? { action, revision: 1, templateRevision: 3, tagIds: [work] }
              : { action, revision: 1, templateRevision: 3 },
        }),
      ).rejects.toMatchObject({ status: 400 });
    await write(finish(false, 1, 3));
    expect(await row(read(next), templateId + "_" + next)).toMatchObject({
      done: false,
      tagIds: [personal],
      tagOverride: false,
    });

    // The catalog lookup runs inside the week's own read transaction.
    const spy = vi.spyOn(db, "request");
    await read(next);
    const batchGet = z.object({ documents: z.array(z.string()), transaction: z.string() });
    const reads = spy.mock.calls
      .filter((call) => call[0] === ":batchGet")
      .map((call) => batchGet.parse(call[1]));
    expect(reads.map((batch) => batch.documents.length > 1)).toEqual([false, true]);
    expect(new Set(reads.map((batch) => batch.transaction)).size).toBe(1);
  });

  it("leaves out tags the catalog no longer has without changing what is stored", async () => {
    const { db, data, write, read, doc } = tagged();
    await write(created);
    await write(defaults(next, [learning, gone], 1));
    await write(own(later, [gone]));
    data.delete(tagName("owner", gone));
    expect((await read(later)).templates[0]?.tags).toEqual([
      { date, tagIds: [work] },
      { date: next, tagIds: [learning] },
    ]);
    // The last tag of an individual selection was deleted: still individual, now empty.
    expect((await read(later)).tasks.map((t) => [t.id, t.tagIds, t.tagOverride])).toEqual([
      [templateId + "_" + later, [], true],
    ]);
    expect(await row(read(next), templateId + "_" + next)).toMatchObject({
      tagIds: [learning],
      tagOverride: false,
    });
    // The reference stays in storage until the selection is replaced.
    expect(doc("templates", templateId)).toMatchObject({
      tags: [
        { date, tagIds: [work] },
        { date: next, tagIds: [learning, gone] },
      ],
    });
    expect(doc("tasks", templateId + "_" + later)).toMatchObject({ tags: [gone] });

    // A failed catalog read is a service error, never an empty selection.
    const request = db.request.bind(db);
    vi.spyOn(db, "request").mockImplementation(async (path, body) => {
      if (path === ":batchGet" && JSON.stringify(body).includes("/tagCatalogs/"))
        throw new FirestoreError("UNAVAILABLE");
      return request(path, body);
    });
    await expect(read(later)).rejects.toBeInstanceOf(FirestoreError);
  });

  it("moves or deletes a survivor exactly once with its resolved tags", async () => {
    const { write, read, doc, stored } = tagged();
    await write(created);
    await write({
      kind: "schedule",
      id: templateId,
      value: { action: "rename", revision: 1, date: later, title: "Later" },
    });
    await write(own(later, [learning]));
    await write({
      kind: "occurrence",
      id: templateId,
      date: "2027-01-18",
      value: { action: "rename", revision: 0, templateRevision: 2, title: "Mine" },
    });
    await write({
      kind: "schedule",
      id: templateId,
      value: { action: "stop", revision: 2, date: next },
    });
    expect(stored()).toBe(3);
    const week = await read(later);
    expect(week.templates[0]).toMatchObject({ stop: next, titles: [{ date, title: "Review" }] });
    // A tag-only survivor keeps the title it showed; a renamed one in a later week keeps inherited tags.
    expect(week.tasks.map((t) => [t.title, t.tagIds, t.tagOverride, t.templateId])).toEqual([
      ["Later", [learning], true, null],
    ]);
    expect((await read("2027-01-18")).tasks.map((t) => [t.title, t.tagIds, t.templateId])).toEqual([
      ["Mine", [work], null],
    ]);

    // One write turns the exception into a one-off that keeps its resolved tags.
    const key = templateId + "_" + later;
    const move = {
      kind: "task" as const,
      id: key,
      value: { title: "Later", date: "2027-01-12", done: false, revision: 1, templateRevision: 3 },
    };
    await write(move);
    expect(stored()).toBe(3);
    expect(doc("tasks", key)).toMatchObject({
      id: key,
      date: "2027-01-12",
      tagIds: [learning],
      templateId: null,
      revision: 2,
    });
    expect(await row(read(later), key)).toMatchObject({
      date: "2027-01-12",
      tagIds: [learning],
      tagOverride: false,
    });
    await expect(write(move)).rejects.toMatchObject({ status: 409 });
    // An explicit selection replaces the carried one; omitting it later preserves it.
    await write({ ...move, value: { ...move.value, revision: 2, tagIds: [personal] } });
    expect(doc("tasks", key)).toMatchObject({ tagIds: [personal] });
    await write({ ...move, value: { ...move.value, revision: 3, done: true } });
    expect(doc("tasks", key)).toMatchObject({ tagIds: [personal], done: true });

    const other = templateId + "_2027-01-18";
    const remove = {
      kind: "delete" as const,
      id: other,
      value: { revision: "1", templateRevision: "3" },
    };
    await write(remove);
    expect(doc("tasks", other)).toEqual({ deleted: true, revision: 2 });
    await expect(write(remove)).rejects.toMatchObject({ status: 409 });
    await expect(
      write({ kind: "delete", id: templateId + "_2027-01-25", value: { revision: "0" } }),
    ).rejects.toMatchObject({ status: 404 });
  });
});
