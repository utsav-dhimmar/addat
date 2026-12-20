import { expect, it } from "vitest";
import {
  saveMilestoneSchema,
  milestoneParamsSchema,
  milestoneYearSchema,
  removeMilestoneSchema,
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
  const item = { ...input, id: crypto.randomUUID(), revision: 1 };
  const year = { year: "2028", today: "2027-01-01", timeZone: "UTC", milestones: [item] };
  expect(milestoneYearSchema.safeParse(year).success).toBe(true);
  for (const milestones of [
    [item, item],
    [{ ...item, id: "no" }],
    [{ ...item, revision: 0 }],
    [{ ...item, year: "2029" }],
  ])
    expect(milestoneYearSchema.safeParse({ ...year, milestones }).success).toBe(false);
});
