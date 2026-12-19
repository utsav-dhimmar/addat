import { expect, it } from "vitest";
import { changeOccurrence, covers, occurrence, revise } from "../src/planner";
const date = "2027-01-01";
const s = {
  id: "one",
  revision: 1,
  weekday: 5,
  start: date,
  stop: null,
  titles: [
    { date, title: "First" },
    { date: "2027-03-05", title: "March" },
  ],
};
const base = { date, revision: 1, templateRevision: 1 };
const rename = { ...base, action: "rename" as const, title: "Mine" };
const stop = { ...base, action: "stop" as const };
it("uses ordered effective dates", () => {
  expect(covers(s, "2026-12-25")).toBe(false);
  expect(covers(s, "2027-01-02")).toBe(false);
  expect(revise(s, stop, "2027-01-02")).toBeNull();
  const edited = revise(s, { ...rename, date: "2027-02-05" }, date);
  expect(edited?.titles.map((t) => t.title)).toEqual(["First", "Mine", "March"]);
  expect(revise(s, rename, date)?.titles.map((t) => t.title)).toEqual(["Mine", "March"]);
  expect(revise(s, { ...stop, date: "2027-02-05" }, date)?.titles).toHaveLength(1);
});
it("keeps exceptions independent through rename, restore and stop", () => {
  const other = { ...s, id: "two" };
  expect(occurrence(s, date)?.id).not.toBe(occurrence(other, date)?.id);
  const done = changeOccurrence(s, date, { ...base, action: "complete", done: true });
  const mine = changeOccurrence(s, date, rename);
  const renamed = revise(s, rename, date);
  const ended = revise(s, stop, date);
  if (!done || !mine || !ended || !renamed) throw Error();
  const skip = { ...base, action: "skip" as const, skipped: true };
  expect(changeOccurrence(s, date, skip, done)).toBeNull();
  expect(occurrence(renamed, date, done)?.title).toBe("First");
  const open = changeOccurrence(renamed, date, { ...base, action: "complete", done: false }, done);
  expect(occurrence(renamed, date, open ?? undefined)?.title).toBe("Mine");
  const skipped = changeOccurrence(s, date, skip, mine);
  if (!skipped) throw Error();
  expect(changeOccurrence(s, date, { ...skip, skipped: false }, skipped)).toMatchObject({
    personal: "Mine",
    skipped: false,
  });
  expect(
    [done, mine, skipped, { ...skipped, personal: null }, undefined].map(
      (e) => occurrence(ended, date, e)?.title,
    ),
  ).toEqual(["First", "Mine", undefined, undefined, undefined]);
});
