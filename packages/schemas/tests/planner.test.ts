import { describe, expect, it } from "vitest";
import {
  createTemplateSchema,
  editTextSchema,
  exceptionSchema,
  mondaySchema,
  occurrenceEditSchema,
  saveTaskSchema,
  scheduleEditSchema,
  scheduleSchema,
  storedScheduleSchema,
  storedTaskSchema,
  taskIdSchema,
  taskSchema,
} from "../src/planner";

it("bounds inputs and distinguishes clearing from omission", () => {
  const valid = { title: "a".repeat(200), date: "2024-02-29", done: false, revision: 0 };
  expect(saveTaskSchema.parse(valid)).toEqual(valid);
  for (const bad of [
    { title: " " },
    { title: valid.title + "x" },
    { date: "2025-02-29" },
    { revision: -1 },
    { uid: "fake" },
  ])
    expect(saveTaskSchema.safeParse({ ...valid, ...bad }).success).toBe(false);
  expect(taskIdSchema.safeParse("../evil").success).toBe(false);
  expect(mondaySchema.safeParse("2027-01-01").success).toBe(false);
  expect(editTextSchema.parse({ revision: 1, focus: "", notes: "a\nb" }).notes).toBe("a\nb");
  for (const patch of [{}, { notes: "x".repeat(10001) }, { focus: "x\ny" }])
    expect(editTextSchema.safeParse({ revision: 1, ...patch }).success).toBe(false);
});

const date = "2027-01-01";
const id = "550e8400-e29b-41d4-a716-446655440010";
const tag = (n: number) => `550e8400-e29b-41d4-a716-44665544000${n}`;
const five = [1, 2, 3, 4, 5].map(tag);

describe("planner assignments", () => {
  it("keeps omission, replacement and clearing apart on creation and task saves", () => {
    const task = { title: "a", date: "2024-02-29", done: false, revision: 0 };
    expect(saveTaskSchema.parse(task)).toEqual(task);
    expect(saveTaskSchema.parse({ ...task, tagIds: [] })).toEqual({ ...task, tagIds: [] });
    // UUID letters are case-insensitive, so the selection is stored in one case.
    expect(saveTaskSchema.parse({ ...task, tagIds: [tag(1).toUpperCase()] })).toEqual({
      ...task,
      tagIds: [tag(1)],
    });
    for (const tagIds of [[...five, tag(6)], [tag(1), tag(1).toUpperCase()], ["../evil"]])
      expect(saveTaskSchema.safeParse({ ...task, tagIds }).success).toBe(false);

    const template = { revision: 0, weekday: 5, start: date, title: "x" };
    expect(createTemplateSchema.parse(template)).toEqual(template);
    expect(createTemplateSchema.parse({ ...template, tagIds: five })).toEqual({
      ...template,
      tagIds: five,
    });
    expect(createTemplateSchema.safeParse({ ...template, tagIds: [...five, tag(6)] }).success).toBe(
      false,
    );
  });

  it("accepts dated tag changes, single-date replacement and reset", () => {
    const set = { revision: 1, date, action: "setTags", tagIds: [tag(1)] };
    expect(scheduleEditSchema.parse(set)).toEqual(set);
    expect(scheduleEditSchema.safeParse({ ...set, tagIds: "x" }).success).toBe(false);
    expect(scheduleEditSchema.safeParse({ ...set, tagIds: [] }).success).toBe(true);

    const own = { revision: 0, templateRevision: 1, action: "setTags", tagIds: [] };
    const reset = { revision: 0, templateRevision: 1, action: "resetTags" };
    expect(occurrenceEditSchema.parse(own)).toEqual(own);
    expect(occurrenceEditSchema.parse(reset)).toEqual(reset);
    for (const bad of [
      { ...own, tagIds: [tag(1), tag(1).toUpperCase()] },
      { ...own, tagIds: [tag(1), tag(2), tag(3), tag(4), tag(5), tag(6)] },
      { ...own, templateRevision: undefined },
      { revision: 0, action: "resetTags" },
    ])
      expect(occurrenceEditSchema.safeParse(bad).success).toBe(false);
  });

  it("reads older records as untagged and rejects malformed assignment data", () => {
    const legacy = {
      revision: 1,
      date,
      templateId: id,
      personal: null,
      completed: null,
      skipped: false,
    };
    expect(exceptionSchema.parse(legacy)).toEqual({ ...legacy, tags: null, completedTags: null });
    expect(exceptionSchema.parse({ ...legacy, tags: [], completedTags: [tag(1)] })).toEqual({
      ...legacy,
      tags: [],
      completedTags: [tag(1)],
    });
    for (const bad of [
      { tags: "x" },
      { tags: [tag(1), tag(1).toUpperCase()] },
      { completedTags: [tag(1), tag(1)] },
    ])
      expect(exceptionSchema.safeParse({ ...legacy, ...bad }).success).toBe(false);

    const schedule = {
      id,
      revision: 1,
      weekday: 5,
      start: date,
      stop: null,
      titles: [{ date, title: "x" }],
    };
    expect(storedScheduleSchema.parse(schedule)).toEqual({ ...schedule, tags: [], detached: [] });
    // A stop at the first date leaves no live changes behind.
    expect(storedScheduleSchema.parse({ ...schedule, stop: date, titles: [] }).titles).toEqual([]);
    expect(
      storedScheduleSchema.safeParse({ ...schedule, tags: [{ date, tagIds: [tag(1), tag(1)] }] })
        .success,
    ).toBe(false);
    expect(scheduleSchema.safeParse(schedule).success).toBe(false);
    expect(scheduleSchema.parse({ ...schedule, tags: [{ date, tagIds: [tag(1)] }] })).toEqual({
      ...schedule,
      tags: [{ date, tagIds: [tag(1)] }],
    });
    // The canceled portions of a schedule are storage-only.
    expect(
      scheduleSchema.safeParse({
        ...schedule,
        tags: [],
        detached: [],
      }).success,
    ).toBe(false);

    const oneOff = {
      id,
      revision: 1,
      title: "x",
      date,
      done: false,
      templateId: null,
      templateRevision: null,
      skipped: false,
    };
    expect(storedTaskSchema.parse(oneOff)).toEqual({ ...oneOff, tagIds: [] });
    expect(storedTaskSchema.safeParse({ ...oneOff, tagOverride: false }).success).toBe(false);
    expect(taskSchema.safeParse(oneOff).success).toBe(false);
    expect(taskSchema.safeParse({ ...oneOff, tagIds: [tag(1)] }).success).toBe(false);
    expect(taskSchema.parse({ ...oneOff, tagIds: [], tagOverride: false })).toEqual({
      ...oneOff,
      tagIds: [],
      tagOverride: false,
    });
  });
});
