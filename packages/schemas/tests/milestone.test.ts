import { expect, it } from "vitest";
import {
  saveMilestoneSchema,
  milestoneParamsSchema,
  milestoneSchema,
  milestoneYearSchema,
  removeMilestoneSchema,
  storedMilestoneSchema,
} from "../src/milestone";
const input = {
  year: "2028",
  title: "  Visit Japan ",
  notes: "one\ntwo",
  targetDate: null,
  done: false,
  revision: 0,
};
it("validates full replacements, identifiers and deletion revisions", () => {
  expect(saveMilestoneSchema.parse(input)).toEqual({ ...input, title: "Visit Japan" });
  expect(
    saveMilestoneSchema.safeParse({ ...input, title: "a".repeat(200), notes: "a".repeat(10000) })
      .success,
  ).toBe(true);
  for (const bad of [
    { title: " " },
    { title: "a\nb" },
    { title: "a".repeat(201) },
    { notes: "a".repeat(10001) },
    { done: undefined },
    { targetDate: undefined },
    { ownerId: "x" },
    { revision: -1 },
    { revision: 1.5 },
  ]) {
    expect(saveMilestoneSchema.safeParse({ ...input, ...bad }).success).toBe(false);
  }
  expect(milestoneParamsSchema.safeParse({ milestoneId: "bad" }).success).toBe(false);
  for (const revision of ["0", "-1", "1.5", "1e2"])
    expect(removeMilestoneSchema.safeParse({ revision }).success).toBe(false);
});
it("accepts complete years and rejects impossible or mismatched dates", () => {
  for (const date of ["0100-01-01", "9999-12-31", "2028-02-29"])
    expect(
      saveMilestoneSchema.safeParse({ ...input, year: date.slice(0, 4), targetDate: date }).success,
    ).toBe(true);
  for (const year of ["0099", "202", "20280", "20ab"])
    expect(saveMilestoneSchema.safeParse({ ...input, year }).success).toBe(false);
  for (const targetDate of ["2027-02-29", "2028-01-01"])
    expect(saveMilestoneSchema.safeParse({ ...input, year: "2027", targetDate }).success).toBe(
      false,
    );
});
it("rejects malformed, duplicated and misplaced results", () => {
  const item = { ...input, id: crypto.randomUUID(), revision: 1, tagIds: new Array<string>() };
  const year = { year: "2028", today: "2027-01-01", timeZone: "UTC", milestones: [item] };
  expect(milestoneYearSchema.safeParse(year).success).toBe(true);
  for (const milestones of [
    [item, item],
    [{ ...item, id: "no" }],
    [{ ...item, revision: 0 }],
    [{ ...item, year: "2029" }],
    [{ ...item, tagIds: undefined }],
  ])
    expect(milestoneYearSchema.safeParse({ ...year, milestones }).success).toBe(false);
});

const tag = (n: number) => `0b6aa72a-2d63-4c02-8a2c-6a5f420ee49${n}`;
it("keeps omission, replacement and clearing apart for tags", () => {
  // A save without tags keeps whatever is saved; an array replaces it, even an empty one.
  expect(saveMilestoneSchema.parse(input)).not.toHaveProperty("tagIds");
  expect(saveMilestoneSchema.parse({ ...input, tagIds: [] }).tagIds).toEqual([]);
  expect(saveMilestoneSchema.parse({ ...input, tagIds: [tag(0).toUpperCase()] }).tagIds).toEqual([
    tag(0),
  ]);
  for (const tagIds of [[tag(0), tag(0).toUpperCase()], [1, 2, 3, 4, 5, 6].map(tag), "x"])
    expect(saveMilestoneSchema.safeParse({ ...input, tagIds }).success).toBe(false);
  // A stored record without tags predates assignment; a listed milestone always names them.
  const saved = { ...input, id: crypto.randomUUID(), revision: 1 };
  expect(storedMilestoneSchema.parse(saved).tagIds).toEqual([]);
  expect(milestoneSchema.safeParse(saved).success).toBe(false);
  expect(milestoneSchema.parse({ ...saved, tagIds: [tag(1)] }).tagIds).toEqual([tag(1)]);
  expect(storedMilestoneSchema.safeParse({ ...saved, tagIds: [tag(0), tag(0)] }).success).toBe(
    false,
  );
});
