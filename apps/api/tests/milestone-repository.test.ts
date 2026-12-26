import { it, expect, vi } from "vitest";
import { FirestoreError, firestoreOwnerKey } from "../src/firestore";
import { TagAssignmentError } from "../src/tags/tag-lookup";
import { memoryFirestore } from "./memory-firestore";
import { milestoneRepository } from "../src/planner/milestone-repository";
const id = crypto.randomUUID();
const item = {
  year: "2028",
  title: "Marathon",
  notes: "Training",
  done: true,
  targetDate: "2028-02-29",
  revision: 0,
};
function fixture() {
  const memory = memoryFirestore();
  const repo = milestoneRepository(memory.db, "owner");
  const list = async (year = item.year) => (await repo.read(year, "2027-01-01", "UTC")).milestones;
  return { ...memory, list, write: repo.write };
}

it("reads one owner and year without creating any records", async () => {
  const { db, data, requests, list, write } = fixture();
  expect(await list()).toEqual([]);
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatch(/:runQuery$/);
  expect(data.size).toBe(0);
  await write(id, { ...item, targetDate: null });
  await write(crypto.randomUUID(), { ...item, year: "2029", targetDate: null });
  expect(await list()).toMatchObject([{ id, targetDate: null }]);
  expect(
    (await milestoneRepository(db, "other").read(item.year, "2027-01-01", "UTC")).milestones,
  ).toEqual([]);
});
it("rejects malformed data, wrong document IDs and mismatched indexed years", async () => {
  const { db, list, write, data } = fixture();
  await write(id, item);
  const valid = [...data.values()][0];
  if (!valid) throw Error("Missing fixture");
  const spy = vi.spyOn(db, "request");
  for (const document of [
    { ...valid, fields: { data: { stringValue: "bad" } } },
    { ...valid, name: "wrong" },
    { ...valid, fields: { ...valid.fields, year: { stringValue: "2029" } } },
  ]) {
    spy.mockResolvedValueOnce([{ document }]);
    await expect(list()).rejects.toThrow();
  }
});
it("retries transactions and never reuses an ID or affects another matching title", async () => {
  const { write, list, failNextCommit, data } = fixture();
  await expect(write(id, { ...item, revision: 1 })).rejects.toMatchObject({ status: 404 });
  failNextCommit();
  await write(id, item);
  await expect(write(id, item)).rejects.toMatchObject({ status: 409 });
  await write(crypto.randomUUID(), item);
  expect(await list()).toHaveLength(2);
  await write(id, { ...item, done: false, revision: 1 });
  await expect(write(id, { deleted: true, revision: 1 })).rejects.toMatchObject({ status: 409 });
  await write(id, { deleted: true, revision: 2 });
  expect(await list()).toMatchObject([{ done: true }]);
  expect([...data.values()].find((doc) => doc.name.endsWith(id))?.fields).toEqual({
    data: { stringValue: JSON.stringify({ deleted: true, revision: 3 }) },
  });
  await expect(write(id, item)).rejects.toMatchObject({ status: 409 });
});
it("moves once, rejecting mixed edits, failed commits and a competing revision", async () => {
  const { db, write, list } = fixture();
  await write(id, item);
  const move = { ...item, year: "2029", targetDate: null, revision: 1 };
  for (const changes of [{ title: "new" }, { notes: "" }, { done: false }])
    await expect(write(id, { ...move, ...changes })).rejects.toMatchObject({ status: 400 });
  const request = db.request.bind(db);
  const spy = vi.spyOn(db, "request").mockImplementation(async (path, body) => {
    if (path === ":commit") throw Error("offline");
    return request(path, body);
  });
  await expect(write(id, move)).rejects.toThrow("offline");
  spy.mockRestore();
  expect(await list()).toHaveLength(1);
  expect(await list("2029")).toEqual([]);
  await write(id, move);
  await expect(write(id, { ...move, year: "2030" })).rejects.toMatchObject({ status: 409 });
  expect(await list()).toEqual([]);
  expect(await list("2029")).toEqual([{ ...move, id, revision: 2, tagIds: [] }]);
  expect(await list("2030")).toEqual([]);
});

const tag = (n: number) => `0b6aa72a-2d63-4c02-8a2c-6a5f420ee49${n}`;
const work = tag(0),
  learning = tag(1),
  gone = tag(2);
/** Catalog documents for the owner, seeded the way the tag repository stores them. */
function seed(memory: ReturnType<typeof memoryFirestore>, ...ids: string[]) {
  for (const tagId of ids) {
    const name = `${memory.db.documents}/tagCatalogs/${firestoreOwnerKey("owner")}/tags/${tagId}`;
    memory.data.set(name, {
      name,
      fields: { name: { stringValue: tagId }, color: { stringValue: "#123456" } },
    });
  }
}
/** Decoded JSON of one stored milestone. */
function stored(memory: ReturnType<typeof memoryFirestore>, key: string): unknown {
  const doc = [...memory.data.values()].find((d) => d.name.endsWith("/" + key));
  return doc ? JSON.parse(String(doc.fields.data?.stringValue)) : undefined;
}

it("assigns only catalog tags, keeps them across toggles and moves, and rejects a mixed move", async () => {
  const memory = fixture();
  seed(memory, work, learning);
  const { write, list, data, db } = memory;
  // A tag outside the owner's catalog rejects the whole write. A duplicate ID is
  // malformed input, which the route refuses before storage is opened.
  await expect(write(id, { ...item, tagIds: [gone] })).rejects.toBeInstanceOf(TagAssignmentError);
  await expect(write(id, { ...item, tagIds: [work, work] })).rejects.toThrow();
  expect(data.size).toBe(2);
  await write(id, { ...item, tagIds: [work] });
  expect(await list()).toMatchObject([{ id, tagIds: [work] }]);
  // A move is refused when it also changes the selection, in any order, or any other field.
  const move = { ...item, year: "2029", targetDate: null, revision: 1 };
  await expect(write(id, { ...move, tagIds: [] })).rejects.toMatchObject({ status: 400 });
  await expect(write(id, { ...move, tagIds: [learning] })).rejects.toMatchObject({ status: 400 });
  expect(await list("2029")).toEqual([]);
  // The same set is the same selection, whatever its order.
  await write(id, { ...move, tagIds: [work] });
  expect(await list("2029")).toMatchObject([{ id, year: "2029", tagIds: [work] }]);
  // A toggle that omits the tags keeps them and never reads the catalog.
  const request = db.request.bind(db);
  const spy = vi.spyOn(db, "request").mockImplementation((path, body) => {
    if (JSON.stringify(body).includes("/tagCatalogs/")) throw Error("Unexpected catalog read");
    return request(path, body);
  });
  await write(id, { ...move, done: false, revision: 2 });
  spy.mockRestore();
  expect(await list("2029")).toMatchObject([{ done: false, tagIds: [work] }]);
  // An explicit array replaces the set and an empty one clears it.
  await write(id, { ...move, done: false, revision: 3, tagIds: [learning, work] });
  expect(stored(memory, id)).toMatchObject({ tagIds: [learning, work] });
  await write(id, { ...move, done: false, revision: 4, tagIds: [] });
  expect(await list("2029")).toMatchObject([{ tagIds: [] }]);
  // An older revision changes nothing.
  await expect(write(id, { ...move, revision: 2, tagIds: [work] })).rejects.toMatchObject({
    status: 409,
  });
  expect(await list("2029")).toMatchObject([{ tagIds: [] }]);
});

it("reads older records as untagged and leaves deleted tags out without rewriting them", async () => {
  const memory = fixture();
  seed(memory, work, gone);
  const { write, list, data, db } = memory;
  await write(id, { ...item, tagIds: [work, gone] });
  // A record saved before assignment existed carries no tagIds at all.
  const legacy = crypto.randomUUID();
  await write(legacy, item);
  const record = [...data.values()].find((d) => d.name.endsWith("/" + legacy));
  if (!record) throw Error("Missing record");
  const { year, title, notes, done, targetDate } = item;
  record.fields = {
    year: { stringValue: year },
    data: {
      stringValue: JSON.stringify({
        id: legacy,
        year,
        title,
        notes,
        done,
        targetDate,
        revision: 1,
      }),
    },
  };
  data.delete(`${db.documents}/tagCatalogs/${firestoreOwnerKey("owner")}/tags/${gone}`);
  const rows = await list();
  expect(rows.find((row) => row.id === legacy)?.tagIds).toEqual([]);
  expect(rows.find((row) => row.id === id)?.tagIds).toEqual([work]);
  // The deleted reference stays in storage until the owner next saves the selection.
  expect(stored(memory, id)).toMatchObject({ tagIds: [work, gone] });
  // A failed catalog read is a service error, never an empty selection.
  const request = db.request.bind(db);
  const failing = vi.spyOn(db, "request").mockImplementation(async (path, body) => {
    if (path === ":batchGet" && JSON.stringify(body).includes("/tagCatalogs/"))
      throw new FirestoreError("UNAVAILABLE");
    return request(path, body);
  });
  await expect(list()).rejects.toBeInstanceOf(FirestoreError);
  failing.mockRestore();
  await write(id, { ...item, year: "2029", targetDate: null, revision: 1, tagIds: [work] });
  expect(await list("2029")).toMatchObject([{ id, tagIds: [work] }]);
  expect(stored(memory, id)).toMatchObject({ tagIds: [work] });
  // A deletion marker carries no tags and leaves the year's query.
  await write(legacy, { deleted: true, revision: 1 });
  expect(stored(memory, legacy)).toEqual({ deleted: true, revision: 2 });
  expect(await list()).toEqual([]);
});
