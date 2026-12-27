import { describe, expect, it, vi } from "vitest";
import { z } from "@hono/zod-openapi";
import { FirestoreError, firestoreOwnerKey } from "../src/firestore";
import { createHabitRepository } from "../src/habits/habit-repository";
import { createTagRepository } from "../src/tags/tag-repository";
import { TagAssignmentError } from "../src/tags/tag-lookup";
import { deferred } from "./deferred";
import { memoryFirestore } from "./memory-firestore";

const date = "2026-12-06";
const today = () => date;
const legacyId = "550e8400-e29b-41d4-a716-446655440000";
const habitPath = (owner: string, id: string) =>
  `projects/demo-addat/databases/(default)/documents/habitTrackers/${firestoreOwnerKey(owner)}/habits/${id}`;
/** The JSON a habit definition is stored as. */
function stored(firestore: ReturnType<typeof memoryFirestore>, id: string) {
  const data = firestore.data.get(habitPath("owner", id))?.fields.data?.stringValue;
  if (data === undefined) throw new Error(`No stored habit ${id}`);
  return JSON.parse(data);
}

describe("habit repository", () => {
  it("isolates habit definitions and dates by the verified owner key", async () => {
    const { db } = memoryFirestore();
    const owner = createHabitRepository(db, "owner/一");
    const other = createHabitRepository(db, "owner_一");
    const habit = await owner.create({ type: "boolean", name: "Read" }, today);
    await owner.save(habit.id, date, { value: true }, today);

    expect((await owner.list(date)).habits).toEqual([habit]);
    expect(await other.list(date)).toEqual({ habits: [], todayEntries: [] });
    await expect(other.save(habit.id, date, { value: false }, today)).rejects.toMatchObject({
      kind: "missing",
    });
  });

  it("overlaps Today's entry and tag batches while preserving missing and incomplete entries", async () => {
    const { db, requests } = memoryFirestore();
    const tags = createTagRepository(db, "owner");
    const repo = createHabitRepository(db, "owner");
    const live = await tags.create({ name: "live", color: "#2563EB" });
    const deleted = await tags.create({ name: "deleted", color: "#7C3AED" });
    const read = await repo.create({ type: "boolean", name: "Read", tagIds: [live.id] }, today);
    const walk = await repo.create({ type: "boolean", name: "Walk", tagIds: [deleted.id] }, today);
    const archived = await repo.create({ type: "boolean", name: "Cycle" }, today);
    await repo.save(read.id, date, { value: false }, today);
    await repo.save(archived.id, date, { value: true }, today);
    await repo.change(archived.id, { action: "archive" }, today);
    await tags.remove(deleted.id);

    const lookup = deferred<void>();
    const request = db.request.bind(db);
    const spy = vi.spyOn(db, "request").mockImplementation(async (path, body) => {
      if (path === ":batchGet") await lookup.promise;
      return request(path, body);
    });
    const listed = repo.list(date);
    try {
      await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(3));
      expect(spy.mock.calls[1]?.[1]).toMatchObject({
        documents: [
          habitPath("owner", read.id) + "/entries/" + date,
          habitPath("owner", walk.id) + "/entries/" + date,
        ],
      });
    } finally {
      lookup.resolve();
      await listed;
    }
    expect(await listed).toMatchObject({
      habits: [
        { id: archived.id, archivedDate: date },
        { id: read.id, tagIds: [live.id] },
        { id: walk.id, tagIds: [] },
      ],
      todayEntries: [{ habitId: read.id, date, value: false, complete: false }],
    });
    spy.mockRestore();
    requests.length = 0;
    expect(await createHabitRepository(db, "empty").list(date)).toEqual({
      habits: [],
      todayEntries: [],
    });
    expect(requests).toHaveLength(1);
  });

  it("reuses a single date document for concurrent writes and transaction retries", async () => {
    const firestore = memoryFirestore();
    const repo = createHabitRepository(firestore.db, "owner");
    const habit = await repo.create({ type: "quantity", name: "Walk", target: 5000 }, today);
    firestore.failNextCommit();
    await Promise.all([
      repo.save(habit.id, date, { value: 5000 }, today),
      repo.save(habit.id, date, { value: 5000 }, today),
    ]);

    expect(
      [...firestore.data.keys()].filter((name) => name.endsWith(`/entries/${date}`)),
    ).toHaveLength(1);
    expect((await repo.list(date)).todayEntries).toEqual([
      { habitId: habit.id, date, value: 5000, type: "quantity", target: 5000, complete: true },
    ]);
    expect(firestore.requests).toContain(":rollback");
  });

  it("fails safely on malformed stored documents and malformed listing pages", async () => {
    const firestore = memoryFirestore();
    const repo = createHabitRepository(firestore.db, "owner");
    const broken = habitPath("owner", "broken");
    const cases: Array<[string, Parameters<typeof firestore.data.set>[1]]> = [
      ["invalid JSON payload", { name: broken, fields: { data: { stringValue: "{not json" } } }],
      ["missing data field", { name: broken, fields: {} }],
      [
        "definition outside the contract",
        {
          name: broken,
          fields: { data: { stringValue: JSON.stringify({ id: "broken", type: "counter" }) } },
        },
      ],
    ];
    for (const [label, document] of cases) {
      firestore.data.set(broken, document);
      await expect(repo.list(date), label).rejects.toThrow();
      firestore.data.delete(broken);
    }

    const original = firestore.db.request.bind(firestore.db);
    firestore.db.request = (path, body) =>
      path.split("?")[0]?.endsWith("/habits")
        ? Promise.resolve({ documents: 7 })
        : original(path, body);
    await expect(repo.list(date)).rejects.toThrow();
    firestore.db.request = original;
    await expect(repo.list(date)).resolves.toEqual({ habits: [], todayEntries: [] });
  });

  it("keeps a habit's tags through targets and archiving, guarded by their own revision", async () => {
    const firestore = memoryFirestore();
    const { db } = firestore;
    const tags = createTagRepository(db, "owner");
    const focus = await tags.create({ name: "focus", color: "#2563EB" });
    const study = await tags.create({ name: "study", color: "#7C3AED" });
    const repo = createHabitRepository(db, "owner");
    const read = await repo.create(
      { type: "boolean", name: "Read", tagIds: [focus.id, study.id] },
      today,
    );
    const walk = await repo.create({ type: "quantity", name: "Walk", target: 5000 }, today);
    expect(read).toMatchObject({ tagIds: [focus.id, study.id], tagRevision: 0 });
    expect(walk).toMatchObject({ tagIds: [], tagRevision: 0 });
    await repo.save(read.id, date, { value: true }, today);

    // Tags belong to the whole habit: a later save replaces the set and bumps only the tag revision.
    expect(
      await repo.change(read.id, { action: "setTags", tagIds: [study.id], tagRevision: 0 }, today),
    ).toMatchObject({ tagIds: [study.id], tagRevision: 1 });
    await expect(
      repo.change(read.id, { action: "setTags", tagIds: [], tagRevision: 0 }, today),
    ).rejects.toMatchObject({ kind: "staleTags" });
    expect(stored(firestore, read.id)).toMatchObject({ tagIds: [study.id], tagRevision: 1 });

    // A tag edit and a target edit made from the same read both persist.
    await repo.change(walk.id, { action: "setTags", tagIds: [focus.id], tagRevision: 0 }, today);
    expect(await repo.change(walk.id, { action: "setTarget", target: 4000 }, today)).toMatchObject({
      tagIds: [focus.id],
      tagRevision: 1,
      target: 5000,
      pendingTarget: { target: 4000 },
    });
    await repo.change(walk.id, { action: "setTags", tagIds: [], tagRevision: 1 }, today);
    expect(stored(firestore, walk.id)).toMatchObject({
      targets: [
        { effectiveDate: date, target: 5000 },
        { effectiveDate: "2026-12-07", target: 4000 },
      ],
      tagIds: [],
      tagRevision: 2,
    });

    // Archiving keeps the tags editable and the original archive date in force.
    expect(await repo.change(read.id, { action: "archive" }, today)).toMatchObject({
      archivedDate: date,
      tagIds: [study.id],
      tagRevision: 1,
    });
    expect(
      await repo.change(
        read.id,
        { action: "setTags", tagIds: [focus.id, study.id], tagRevision: 1 },
        today,
      ),
    ).toMatchObject({ archivedDate: date, tagIds: [focus.id, study.id], tagRevision: 2 });
    expect((await repo.list(date)).todayEntries).toEqual([]);
    // Entries, and so streaks and heatmaps, are untouched by every edit above.
    expect(await repo.history(read.id, { from: date, to: date })).toEqual([
      { habitId: read.id, date, type: "boolean", value: true, complete: true },
    ]);

    // A tag that is not in the owner's catalog changes nothing, on create or edit.
    const stray = crypto.randomUUID();
    await expect(
      repo.change(read.id, { action: "setTags", tagIds: [stray], tagRevision: 2 }, today),
    ).rejects.toBeInstanceOf(TagAssignmentError);
    await expect(
      repo.create({ type: "boolean", name: "Bad", tagIds: [stray] }, today),
    ).rejects.toBeInstanceOf(TagAssignmentError);
    expect(stored(firestore, read.id)).toMatchObject({
      tagIds: [focus.id, study.id],
      tagRevision: 2,
    });
    expect((await repo.list(date)).habits.map((habit) => habit.name)).toEqual(["Read", "Walk"]);

    // A deleted tag leaves storage alone but is left out of responses.
    await tags.remove(study.id);
    expect((await repo.list(date)).habits.find((habit) => habit.id === read.id)).toMatchObject({
      tagIds: [focus.id],
    });
    expect(stored(firestore, read.id)).toMatchObject({ tagIds: [focus.id, study.id] });
    await expect(
      repo.change(
        read.id,
        { action: "setTags", tagIds: [focus.id, study.id], tagRevision: 2 },
        today,
      ),
    ).rejects.toBeInstanceOf(TagAssignmentError);
    await repo.change(read.id, { action: "setTags", tagIds: [focus.id], tagRevision: 2 }, today);
    expect(stored(firestore, read.id)).toMatchObject({ tagIds: [focus.id], tagRevision: 3 });
    await repo.change(walk.id, { action: "setTags", tagIds: [focus.id], tagRevision: 2 }, today);
    const plain = await repo.create({ type: "boolean", name: "Sit" }, today);

    // A failed catalog read fails an operation that must resolve tags. It never reads as every tag deleted.
    const original = db.request.bind(db);
    db.request = (path, body) => {
      const names = z.object({ documents: z.array(z.string()) }).safeParse(body);
      return names.success && names.data.documents.some((name) => name.includes("/tagCatalogs/"))
        ? Promise.reject(new FirestoreError("UNAVAILABLE"))
        : original(path, body);
    };
    await expect(repo.list(date)).rejects.toMatchObject({ status: "UNAVAILABLE" });
    await expect(
      repo.change(walk.id, { action: "setTarget", target: 3000 }, today),
    ).rejects.toMatchObject({ status: "UNAVAILABLE" });
    expect(JSON.stringify(stored(firestore, walk.id))).not.toContain("3000");
    // An untagged habit needs no catalog read, so its own edits keep working.
    expect(await repo.change(plain.id, { action: "archive" }, today)).toMatchObject({
      archivedDate: date,
      tagIds: [],
    });
    db.request = original;
    expect((await repo.list(date)).habits.find((habit) => habit.id === walk.id)).toMatchObject({
      tagIds: [focus.id],
      tagRevision: 3,
    });
  });

  it("reads records from before tag assignment as untagged and rejects malformed tag fields", async () => {
    const firestore = memoryFirestore();
    const repo = createHabitRepository(firestore.db, "owner");
    const legacy = habitPath("owner", legacyId);
    const definition = {
      id: legacyId,
      name: "Legacy",
      startDate: date,
      archivedDate: null,
      type: "boolean",
    };
    const write = (value: object) =>
      firestore.data.set(legacy, {
        name: legacy,
        fields: { data: { stringValue: JSON.stringify(value) } },
      });
    write(definition);
    expect((await repo.list(date)).habits).toEqual([{ ...definition, tagIds: [], tagRevision: 0 }]);
    // The first tag edit brings the record up to the current shape.
    const focus = await createTagRepository(firestore.db, "owner").create({
      name: "focus",
      color: "#2563EB",
    });
    expect(
      await repo.change(legacyId, { action: "setTags", tagIds: [focus.id], tagRevision: 0 }, today),
    ).toMatchObject({ tagIds: [focus.id], tagRevision: 1 });
    for (const [label, patch] of [
      ["a tag set that is not an array", { tagIds: "work" }],
      ["a tag ID that is not a UUID", { tagIds: ["work"] }],
      ["a repeated tag", { tagIds: [focus.id, focus.id] }],
      ["more than five tags", { tagIds: Array.from({ length: 6 }, () => crypto.randomUUID()) }],
      ["a negative tag revision", { tagRevision: -1 }],
      ["a fractional tag revision", { tagRevision: 1.5 }],
      ["a tag revision that is not a number", { tagRevision: "1" }],
    ] as const) {
      write({ ...definition, ...patch });
      await expect(repo.list(date), label).rejects.toThrow();
    }
    await expect(repo.change(legacyId, { action: "archive" }, today)).rejects.toThrow();
  });
});
