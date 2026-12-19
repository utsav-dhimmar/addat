import { expect, it, vi } from "vitest";
import { plannerRepository } from "../src/planner/planner-repository";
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
