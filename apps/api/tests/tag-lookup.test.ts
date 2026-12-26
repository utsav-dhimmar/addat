import { describe, expect, it, vi } from "vitest";
import { z } from "@hono/zod-openapi";
import { FirestoreError, readFirestoreDocuments, runFirestoreTransaction } from "../src/firestore";
import {
  availableTagIds,
  requireTagAssignment,
  tagAssignmentResponse,
  tagCatalogPath,
  TagAssignmentError,
} from "../src/tags/tag-lookup";
import { memoryFirestore } from "./memory-firestore";

const id = (n: number) => `0b6aa72a-2d63-4c02-8a2c-6a5f420ee49${n}`;

/** Seeds catalog documents for one owner directly, as the tag repository stores them. */
function seed(firestore: ReturnType<typeof memoryFirestore>, uid: string, ...ids: string[]) {
  for (const tag of ids) {
    const name = `${firestore.db.documents}${tagCatalogPath(uid)}/tags/${tag}`;
    firestore.data.set(name, {
      name,
      fields: { name: { stringValue: tag }, color: { stringValue: "#123456" } },
    });
  }
}

/** The same reader a transaction hands to its writer: a missing document reads as undefined. */
function reader(db: ReturnType<typeof memoryFirestore>["db"]) {
  return async (name: string) => (await readFirestoreDocuments(db, [name])).get(name);
}

function fixture() {
  const firestore = memoryFirestore();
  seed(firestore, "owner", id(0), id(1));
  return firestore;
}

describe("tag catalog lookup", () => {
  it("skips the request for no references and batches repeated ones", async () => {
    const { db } = fixture();
    const spy = vi.spyOn(db, "request");
    expect(await availableTagIds(db, "owner", [])).toEqual(new Set());
    expect(spy).not.toHaveBeenCalled();
    expect(await availableTagIds(db, "owner", [id(0), id(0), id(1), id(0)])).toEqual(
      new Set([id(0), id(1)]),
    );
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toBe(":batchGet");
    const { documents } = z
      .object({ documents: z.array(z.string()) })
      .parse(spy.mock.calls[0]?.[1]);
    expect(documents).toHaveLength(2);
    expect(
      documents.map((name) => [id(0), id(1)].filter((tag) => name.endsWith("/tags/" + tag))),
    ).toEqual([[id(0)], [id(1)]]);
  });

  it("tells a missing ID from a failed read", async () => {
    const { db, requests } = fixture();
    // A missing tag is simply absent from the result, and an empty selection reads nothing.
    expect(await availableTagIds(db, "owner", [id(0), id(9)])).toEqual(new Set([id(0)]));
    await requireTagAssignment(db, reader(db), "owner", []);
    expect(requests).toHaveLength(1);
    await expect(
      requireTagAssignment(db, reader(db), "owner", [id(0), id(1)]),
    ).resolves.toBeUndefined();
    await expect(
      requireTagAssignment(db, reader(db), "owner", [id(0), id(9)]),
    ).rejects.toBeInstanceOf(TagAssignmentError);

    // A failed read is neither "missing" nor a rejection of the selection.
    db.request = () => Promise.reject(new FirestoreError("UNAVAILABLE"));
    await expect(availableTagIds(db, "owner", [id(0)])).rejects.toMatchObject({
      status: "UNAVAILABLE",
    });
    await expect(requireTagAssignment(db, reader(db), "owner", [id(0)])).rejects.toMatchObject({
      status: "UNAVAILABLE",
    });
    expect(tagAssignmentResponse).toEqual({
      error: expect.stringContaining("no longer in your catalog"),
      field: "tagIds",
    });
  });

  it("never resolves another owner's catalog", async () => {
    const firestore = fixture();
    const { db } = firestore;
    seed(firestore, "other", id(9));
    expect(await availableTagIds(db, "other", [id(0), id(9)])).toEqual(new Set([id(9)]));
    expect(await availableTagIds(db, "owner", [id(9)])).toEqual(new Set());
    await expect(requireTagAssignment(db, reader(db), "other", [id(0)])).rejects.toBeInstanceOf(
      TagAssignmentError,
    );
    await expect(requireTagAssignment(db, reader(db), "owner", [id(9)])).rejects.toBeInstanceOf(
      TagAssignmentError,
    );
    await expect(requireTagAssignment(db, reader(db), "other", [id(9)])).resolves.toBeUndefined();
  });

  it("re-validates on a write retry and leaves the item unwritten after a deletion", async () => {
    const { db, data } = fixture();
    const item = `${db.documents}/habits/item`;
    const write = { update: { name: item, fields: { data: { stringValue: "{}" } } } };
    const original = db.request.bind(db);
    let commits = 0;
    db.request = async (path, body) => {
      if (path === ":commit") {
        commits++;
        // The tag disappears after the first validation and before the retry.
        data.delete(`${db.documents}${tagCatalogPath("owner")}/tags/${id(1)}`);
        throw new FirestoreError("ABORTED");
      }
      return original(path, body);
    };
    const attempt = () =>
      runFirestoreTransaction(db, async (get, writes) => {
        await requireTagAssignment(db, get, "owner", [id(0), id(1)]);
        writes.push(write);
        return "saved";
      });
    await expect(attempt()).rejects.toBeInstanceOf(TagAssignmentError);
    expect(commits).toBe(1);
    expect(data.has(item)).toBe(false);

    // The surviving tag alone is accepted once storage accepts commits again.
    db.request = original;
    await expect(attempt()).rejects.toBeInstanceOf(TagAssignmentError);
    await expect(
      runFirestoreTransaction(db, async (get, writes) => {
        await requireTagAssignment(db, get, "owner", [id(0)]);
        writes.push(write);
      }),
    ).resolves.toBeUndefined();
    expect(data.has(item)).toBe(true);
  });
});
