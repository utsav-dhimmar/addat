import { describe, expect, it } from "vitest";
import { createHabitRepository } from "../src/habits/habit-repository";
import { memoryFirestore } from "./memory-firestore";

const date = "2026-12-06";
const today = () => date;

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
});
