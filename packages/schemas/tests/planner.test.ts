import { it, expect } from "vitest";
import { editTextSchema, saveTaskSchema, mondaySchema, taskIdSchema } from "../src/planner";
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
