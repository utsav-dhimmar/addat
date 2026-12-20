import { it, expect, vi } from "vitest";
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
  expect(await list("2029")).toEqual([{ ...move, id, revision: 2 }]);
  expect(await list("2030")).toEqual([]);
});
