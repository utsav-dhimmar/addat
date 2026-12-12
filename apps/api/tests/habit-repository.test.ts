import { describe, expect, it } from "vitest";
import { firestoreOwnerKey } from "../src/firestore";
import { createHabitRepository } from "../src/habits/habit-repository";
import { memoryFirestore } from "./memory-firestore";

const date = "2026-12-06";
const today = () => date;
const habitPath = (owner: string, id: string) =>
  `projects/demo-addat/databases/(default)/documents/habitTrackers/${firestoreOwnerKey(owner)}/habits/${id}`;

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

  it("fails safely on malformed stored documents and malformed listing pages", async () => {
    const firestore = memoryFirestore();
    const repo = createHabitRepository(firestore.db, "owner");
    const broken = habitPath("owner", "broken");
    const cases: Array<[string, Parameters<typeof firestore.data.set>[1]]> = [
      ["invalid JSON payload", { name: broken, fields: { data: { stringValue: "{not json" } } }],
      ["missing data field", { name: broken, fields: {} }],
      [
        "definition outside the contract",
        {
          name: broken,
          fields: { data: { stringValue: JSON.stringify({ id: "broken", type: "counter" }) } },
        },
      ],
    ];
    for (const [label, document] of cases) {
      firestore.data.set(broken, document);
      await expect(repo.list(date), label).rejects.toThrow();
      firestore.data.delete(broken);
    }

    const original = firestore.db.request.bind(firestore.db);
    firestore.db.request = (path, body) =>
      path.split("?")[0]?.endsWith("/habits")
        ? Promise.resolve({ documents: 7 })
        : original(path, body);
    await expect(repo.list(date)).rejects.toThrow();
    firestore.db.request = original;
    await expect(repo.list(date)).resolves.toEqual({ habits: [], todayEntries: [] });
  });
});
