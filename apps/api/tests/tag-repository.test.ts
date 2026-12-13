import { describe, expect, it } from "vitest";
import { firestoreOwnerKey } from "../src/firestore";
import { createTagRepository } from "../src/tags/tag-repository";
import { memoryFirestore } from "./memory-firestore";

const tagPath = (owner: string, id: string) =>
  `projects/demo-addat/databases/(default)/documents/tagCatalogs/${firestoreOwnerKey(owner)}/tags/${id}`;

describe("tag repository", () => {
  it("fails safely on malformed stored tag documents", async () => {
    const firestore = memoryFirestore();
    const repo = createTagRepository(firestore.db, "owner");
    const broken = tagPath("owner", "broken");
    const cases: Array<
      [string, { name: string; fields: Record<string, { stringValue: string }> }]
    > = [
      ["missing name field", { name: broken, fields: {} }],
      ["missing color field", { name: broken, fields: { name: { stringValue: "Broken" } } }],
      [
        "color outside the contract",
        {
          name: broken,
          fields: { name: { stringValue: "Broken" }, color: { stringValue: "red" } },
        },
      ],
    ];
    for (const [label, document] of cases) {
      firestore.data.set(broken, document);
      await expect(repo.list(), label).rejects.toThrow();
      firestore.data.delete(broken);
    }

    const original = firestore.db.request.bind(firestore.db);
    firestore.db.request = (path, body) =>
      path.includes("/tags?") ? Promise.resolve({ documents: null }) : original(path, body);
    await expect(repo.list()).rejects.toThrow();
    firestore.db.request = original;
  });

  it("creates, updates and removes tags with starter initialization", async () => {
    const firestore = memoryFirestore();
    const repo = createTagRepository(firestore.db, "owner");
    const created = await repo.create({ name: "Focus", color: "#2563EB" });
    expect(created.name).toBe("Focus");
    expect(created.color).toBe("#2563EB");

    const renamed = await repo.update(created.id, { name: "Deep Focus" });
    expect(renamed.name).toBe("Deep Focus");
    expect(renamed.color).toBe("#2563EB");

    const updated = await repo.update(created.id, { color: "#123456" });
    expect(updated.color).toBe("#123456");

    await repo.remove(created.id);
    await expect(repo.update(created.id, { name: "Again" })).rejects.toMatchObject({
      kind: "missing",
    });
  });

  it("rejects duplicate names for creates and renames", async () => {
    const firestore = memoryFirestore();
    const repo = createTagRepository(firestore.db, "owner");
    const first = await repo.create({ name: "Focus", color: "#2563EB" });
    await expect(repo.create({ name: " FOCUS ", color: "#111111" })).rejects.toMatchObject({
      kind: "duplicate",
    });
    const second = await repo.create({ name: "Reading", color: "#111111" });
    await expect(repo.update(second.id, { name: "focus" })).rejects.toMatchObject({
      kind: "duplicate",
    });
    const listed = (await repo.list()).map((tag) => tag.id);
    expect(listed).toContain(first.id);
    expect(listed).toContain(second.id);
  });
});
