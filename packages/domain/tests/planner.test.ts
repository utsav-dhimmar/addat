import { expect, it } from "vitest";
import type { Exception, OccurrenceEdit, StoredSchedule } from "@repo/schemas/planner";
import { changeOccurrence, covers, occurrence, revise } from "../src/planner";

const date = "2027-01-01";
const tag = (n: number) => `550e8400-e29b-41d4-a716-44665544000${n}`;
const work = tag(1),
  learning = tag(2),
  personal = tag(3);
const today = "2026-12-25";
const template = (extra: Partial<StoredSchedule> = {}): StoredSchedule => ({
  id: "one",
  revision: 1,
  weekday: 5,
  start: date,
  stop: null,
  titles: [
    { date, title: "First" },
    { date: "2027-03-05", title: "March" },
  ],
  tags: [],
  detached: [],
  ...extra,
});
const s = template();
const base = { date, revision: 1, templateRevision: 1 };
const rename = { ...base, action: "rename" as const, title: "Mine" };
const stop = { ...base, action: "stop" as const };
const templateTags = (d: string, tagIds: string[], revision = 1) =>
  ({ revision, date: d, action: "setTags", tagIds }) as const;
/** Apply an occurrence edit, failing the test when the domain rejects it. */
function applied(
  schedule: StoredSchedule,
  d: string,
  previous: Exception | undefined,
  edit: OccurrenceEdit,
) {
  const next = changeOccurrence(schedule, d, edit, previous);
  if (!next) throw new Error("Rejected " + edit.action);
  return next;
}
const own = (tagIds: string[], revision = 0) =>
  ({ revision, templateRevision: 1, action: "setTags", tagIds }) as const;
const reset = (revision = 0) => ({ revision, templateRevision: 1, action: "resetTags" }) as const;
const done = (isDone: boolean, revision = 0) =>
  ({ revision, templateRevision: 1, action: "complete", done: isDone }) as const;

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
  const completed = applied(s, date, undefined, done(true));
  const mine = applied(s, date, undefined, rename);
  const renamed = revise(s, rename, date);
  const ended = revise(s, stop, date);
  if (!renamed || !ended) throw Error();
  const skip = { ...base, action: "skip" as const, skipped: true };
  expect(changeOccurrence(s, date, skip, completed)).toBeNull();
  expect(occurrence(renamed, date, completed)?.title).toBe("First");
  const open = applied(renamed, date, completed, done(false, 1));
  expect(occurrence(renamed, date, open)?.title).toBe("Mine");
  const skipped = applied(s, date, mine, skip);
  expect(applied(s, date, skipped, { ...skip, skipped: false })).toMatchObject({
    personal: "Mine",
    skipped: false,
  });
  expect(
    [completed, mine, skipped, { ...skipped, personal: null }, undefined].map(
      (e) => occurrence(ended, date, e)?.title,
    ),
  ).toEqual(["First", "Mine", undefined, undefined, undefined]);
});

it("applies title and tag changes on their own dates", () => {
  const personalFrom = revise(
    template({ tags: [{ date, tagIds: [work] }] }),
    templateTags("2027-03-05", [personal]),
    today,
  );
  const learningFrom = revise(personalFrom ?? s, templateTags("2027-02-05", [learning], 2), today);
  const renamed = revise(
    learningFrom ?? s,
    { revision: 3, date: "2027-02-12", action: "rename", title: "Mine" },
    today,
  );
  if (!personalFrom || !learningFrom || !renamed) throw Error();
  // A rename leaves the tag schedule alone, and a tag change leaves the titles alone.
  expect(renamed.titles.map((t) => t.title)).toEqual(["First", "Mine", "March"]);
  expect(renamed.tags).toEqual([
    { date, tagIds: [work] },
    { date: "2027-02-05", tagIds: [learning] },
    { date: "2027-03-05", tagIds: [personal] },
  ]);
  expect(
    ["2027-01-29", "2027-02-05", "2027-02-26", "2027-03-05", "2027-03-12"].map(
      (d) => occurrence(renamed, d)?.tagIds,
    ),
  ).toEqual([[work], [learning], [learning], [personal], [personal]]);
  expect(occurrence(renamed, "2027-02-05")).toMatchObject({ tagOverride: false });
  // Setting the same date again replaces its change instead of adding a second one.
  const cleared = revise(renamed, templateTags("2027-02-05", [], 4), today);
  expect(cleared?.tags).toHaveLength(3);
  expect(occurrence(cleared ?? renamed, "2027-02-19")?.tagIds).toEqual([]);
});

it("rejects a tag change before today, outside coverage or on another weekday", () => {
  const stopped = template({ stop: "2027-02-26" });
  for (const [d, now] of [
    ["2026-12-25", today],
    ["2027-01-02", today],
    ["2027-02-19", "2027-02-20"],
    ["2027-02-26", today],
    ["2027-03-05", today],
  ] as const)
    expect(revise(stopped, templateTags(d, [work]), now)).toBeNull();
  expect(stopped).toEqual(template({ stop: "2027-02-26" }));
  expect(revise(stopped, templateTags("2027-02-19", [work]), today)).toMatchObject({
    revision: 2,
  });
});

it("keeps an empty selection for one date until the owner returns to template tags", () => {
  const started = template({ tags: [{ date, tagIds: [work] }] });
  const d = "2027-02-05";
  const mine = applied(started, d, undefined, rename);
  const cleared = applied(started, d, mine, own([], 1));
  expect(occurrence(started, d, cleared)).toMatchObject({
    tagIds: [],
    tagOverride: true,
    title: "Mine",
  });
  const changed = revise(started, templateTags(d, [learning]), today);
  if (!changed) throw Error();
  expect(occurrence(changed, d, cleared)).toMatchObject({ tagIds: [], tagOverride: true });
  expect(occurrence(changed, "2027-02-12")).toMatchObject({
    tagIds: [learning],
    tagOverride: false,
  });
  // An equal individual selection is still reported as individual.
  const same = applied(changed, "2027-02-12", undefined, own([learning]));
  expect(occurrence(changed, "2027-02-12", same)).toMatchObject({
    tagIds: [learning],
    tagOverride: true,
  });
  const restored = applied(changed, d, cleared, reset(2));
  expect(occurrence(changed, d, restored)).toMatchObject({
    tagIds: [learning],
    tagOverride: false,
    title: "Mine",
  });
});

it("rejects assignment edits while a date is skipped and restores its selection", () => {
  const d = "2027-01-08";
  const tagged = applied(s, d, undefined, own([work]));
  const skipped = applied(s, d, tagged, {
    revision: 1,
    templateRevision: 1,
    action: "skip",
    skipped: true,
  });
  expect(occurrence(s, d, skipped)).toMatchObject({
    skipped: true,
    tagIds: [work],
    tagOverride: true,
  });
  expect(changeOccurrence(s, d, own([learning], 2), skipped)).toBeNull();
  expect(changeOccurrence(s, d, reset(2), skipped)).toBeNull();
  const restored = applied(s, d, skipped, {
    revision: 2,
    templateRevision: 1,
    action: "skip",
    skipped: false,
  });
  expect(occurrence(s, d, restored)).toMatchObject({
    skipped: false,
    tagIds: [work],
    tagOverride: true,
  });
  expect(occurrence(s, "2027-01-15")).toMatchObject({ tagIds: [], tagOverride: false });
});

it("freezes effective tags on completion and releases them on reopening", () => {
  const started = template({ tags: [{ date, tagIds: [work] }] });
  const second = "2027-01-08";
  const inherited = applied(started, date, undefined, done(true));
  const selected = applied(started, second, undefined, own([learning]));
  const individual = applied(started, second, selected, done(true, 1));
  const changed = revise(started, templateTags(date, [personal]), today);
  if (!changed) throw Error();
  expect(occurrence(changed, date, inherited)).toMatchObject({ tagIds: [work], done: true });
  expect(occurrence(changed, second, individual)).toMatchObject({
    tagIds: [learning],
    tagOverride: true,
    done: true,
  });
  // A completed date must be reopened before its tags can change.
  expect(changeOccurrence(changed, date, own([learning], 1), inherited)).toBeNull();
  expect(changeOccurrence(changed, second, reset(2), individual)).toBeNull();
  const renamed = applied(changed, second, individual, {
    revision: 2,
    templateRevision: 2,
    action: "rename",
    title: "Mine",
  });
  expect(occurrence(changed, second, renamed)).toMatchObject({
    tagIds: [learning],
    done: true,
    title: "Mine",
  });
  const reopened = applied(changed, date, inherited, done(false, 1));
  const kept = applied(changed, second, renamed, done(false, 3));
  expect(reopened).toMatchObject({ completed: null, completedTags: null, tags: null });
  expect(occurrence(changed, date, reopened)).toMatchObject({
    tagIds: [personal],
    tagOverride: false,
    done: false,
  });
  expect(occurrence(changed, second, kept)).toMatchObject({
    tagIds: [learning],
    tagOverride: true,
    done: false,
  });
});

it("reads exceptions saved before assignment as following the template", () => {
  const started = template({ tags: [{ date, tagIds: [work] }] });
  const legacy: Exception = {
    revision: 1,
    date,
    templateId: started.id,
    personal: null,
    completed: "First",
    tags: null,
    completedTags: null,
    skipped: false,
  };
  // A completion without saved IDs is untagged; an open date inherits the defaults.
  expect(occurrence(started, date, legacy)).toMatchObject({
    tagIds: [],
    tagOverride: false,
    done: true,
  });
  expect(
    occurrence(started, "2027-01-08", { ...legacy, date: "2027-01-08", completed: null }),
  ).toMatchObject({
    tagIds: [work],
  });
});

const f1 = "2027-02-05",
  f2 = "2027-02-12",
  f3 = "2027-02-19",
  f4 = "2027-02-26",
  f5 = "2027-03-05";
const skip = (skipped: boolean, revision = 0) =>
  ({ revision, templateRevision: 1, action: "skip", skipped }) as const;
const titled = (title: string, revision = 0) =>
  ({ revision, templateRevision: 1, action: "rename", title }) as const;
const stopped = (d: string, revision = 1) => ({ revision, date: d, action: "stop" }) as const;

it("keeps only completed and individually renamed work after a stop", () => {
  const completed = applied(s, f1, undefined, done(true));
  const open = applied(s, f2, undefined, titled("Open"));
  const hidden = applied(s, f3, applied(s, f3, undefined, titled("Hidden")), skip(true, 1));
  const skipped = applied(s, f4, undefined, skip(true));
  const ended = revise(s, stopped(f1), today);
  if (!ended) throw Error();
  expect(ended).toMatchObject({
    revision: 2,
    stop: f1,
    titles: [{ date, title: "First" }],
    tags: [],
  });
  // The canceled schedule stays available to survivors only.
  expect(ended.detached).toEqual([
    {
      from: f1,
      to: null,
      titles: [
        { date: f1, title: "First" },
        { date: f5, title: "March" },
      ],
      tags: [{ date: f1, tagIds: [] }],
    },
  ]);
  const rows: [string, Exception | undefined][] = [
    [f1, completed],
    [f2, open],
    [f3, hidden],
    [f4, skipped],
    [f5, undefined],
  ];
  expect(rows.map(([d, e]) => occurrence(ended, d, e)?.title)).toEqual([
    "First",
    "Open",
    undefined,
    undefined,
    undefined,
  ]);
  expect(occurrence(ended, f1, completed)).toMatchObject({
    id: "one_" + f1,
    done: true,
    skipped: false,
    templateId: null,
    tagIds: [],
    tagOverride: false,
  });
  expect(occurrence(ended, f2, open)).toMatchObject({
    done: false,
    skipped: false,
    templateId: null,
  });
  // Earlier Fridays keep following the template.
  expect(occurrence(ended, date)).toMatchObject({ title: "First", templateId: "one" });
});

it("preserves a tag-only exception with the title and tags it showed", () => {
  const started = template({
    titles: [
      { date, title: "First" },
      { date: f3, title: "Later" },
    ],
    tags: [
      { date, tagIds: [work] },
      { date: f3, tagIds: [learning] },
    ],
  });
  const tagged = applied(started, f4, undefined, own([personal]));
  const renamed = applied(started, f4, undefined, titled("Mine"));
  const ended = revise(started, stopped(f2), today);
  if (!ended) throw Error();
  // The scheduled rename is canceled, so it is no longer an upcoming change.
  expect(ended.titles).toEqual([{ date, title: "First" }]);
  expect(ended.tags).toEqual([{ date, tagIds: [work] }]);
  expect(ended.detached).toEqual([
    {
      from: f2,
      to: null,
      titles: [
        { date: f2, title: "First" },
        { date: f3, title: "Later" },
      ],
      tags: [
        { date: f2, tagIds: [work] },
        { date: f3, tagIds: [learning] },
      ],
    },
  ]);
  expect(occurrence(ended, f4, tagged)).toMatchObject({
    id: "one_" + f4,
    title: "Later",
    tagIds: [personal],
    tagOverride: true,
    templateId: null,
    done: false,
  });
  expect(occurrence(ended, f4, renamed)).toMatchObject({
    title: "Mine",
    tagIds: [learning],
    tagOverride: false,
  });
  expect(occurrence(ended, f4)).toBeNull();
  // A later template edit touches covered dates only, so it cannot alter the survivor.
  const edited = revise(ended, templateTags(f1, [learning], 2), today);
  if (!edited) throw Error();
  expect(occurrence(edited, f4, tagged)).toMatchObject({ title: "Later", tagIds: [personal] });
  expect(occurrence(edited, f1)).toMatchObject({ tagIds: [learning] });
});

it("keeps only an explicit empty selection among cleared, reset and skipped dates", () => {
  const cleared = applied(s, f1, undefined, own([]));
  const reseted = applied(s, f2, undefined, reset());
  const skipped = applied(s, f3, applied(s, f3, undefined, own([work])), skip(true, 1));
  const ended = revise(s, stopped(f1), today);
  if (!ended) throw Error();
  expect(occurrence(ended, f1, cleared)).toMatchObject({
    title: "First",
    tagIds: [],
    tagOverride: true,
    skipped: false,
    templateId: null,
  });
  expect([occurrence(ended, f2, reseted), occurrence(ended, f3, skipped)]).toEqual([null, null]);
});

it("keeps the inherited tags a renamed occurrence showed when the stop moves earlier", () => {
  const started = template({
    tags: [
      { date, tagIds: [work] },
      { date: f5, tagIds: [personal] },
    ],
  });
  const mine = applied(started, f3, undefined, titled("Mine"));
  const first = revise(started, stopped(f4), today);
  if (!first) throw Error();
  expect(occurrence(first, f3, mine)).toMatchObject({ tagIds: [work], templateId: "one" });
  expect(first.detached).toEqual([
    {
      from: f4,
      to: null,
      titles: [
        { date: f4, title: "First" },
        { date: f5, title: "March" },
      ],
      tags: [
        { date: f4, tagIds: [work] },
        { date: f5, tagIds: [personal] },
      ],
    },
  ]);
  const earlier = revise(first, stopped(f3, 2), today);
  if (!earlier) throw Error();
  // The new portion comes first; the one detached by the earlier stop is untouched.
  expect(earlier.detached).toHaveLength(2);
  expect(earlier.detached[1]).toEqual(first.detached[0]);
  expect(earlier.detached[0]).toEqual({
    from: f3,
    to: f4,
    titles: [{ date: f3, title: "First" }],
    tags: [{ date: f3, tagIds: [work] }],
  });
  expect(occurrence(earlier, f3, mine)).toMatchObject({
    title: "Mine",
    tagIds: [work],
    tagOverride: false,
    templateId: null,
  });
  expect(occurrence(earlier, f4)).toBeNull();
});

it("detaches everything for a stop at the first date and closes the template", () => {
  const started = template({
    tags: [
      { date, tagIds: [work] },
      { date: f1, tagIds: [learning] },
    ],
  });
  // A stop on a change date shows that date's values to the survivors.
  const atChange = revise(started, stopped(f1), today);
  if (!atChange) throw Error();
  expect(atChange.tags).toEqual([{ date, tagIds: [work] }]);
  expect(atChange.detached?.[0]?.tags).toEqual([{ date: f1, tagIds: [learning] }]);

  const ended = revise(started, stopped(date), today);
  if (!ended) throw Error();
  expect(ended).toMatchObject({ revision: 2, stop: date, titles: [], tags: [] });
  expect(ended.detached).toEqual([
    {
      from: date,
      to: null,
      titles: started.titles,
      tags: started.tags,
    },
  ]);
  // Nothing is covered any more, so neither a template edit nor an occurrence edit applies.
  expect(revise(ended, templateTags(f1, [personal], 2), today)).toBeNull();
  expect(changeOccurrence(ended, f1, own([personal]))).toBeNull();
});
