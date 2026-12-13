import { createTagSchema, normalizeTagName, tagSchema } from "@repo/schemas/tag";
import type { CreateTag, Tag, UpdateTag } from "@repo/schemas/tag";
import {
  FirestoreError,
  firestoreOwnerKey,
  listFirestoreCollection,
  runFirestoreTransaction,
} from "../firestore";
import type { Firestore, FirestoreDocument, FirestoreWrite } from "../firestore.types";
import type { TagRepository } from "./tag-repository.types";

const starters: CreateTag[] = [
  { name: "work", color: "#2563EB" },
  { name: "learning", color: "#7C3AED" },
  { name: "health", color: "#059669" },
  { name: "travel", color: "#D97706" },
  { name: "personal", color: "#DB2777" },
];

/** Expected catalog conflicts that the HTTP layer can translate to 404 or 409. */
export class TagRepositoryError extends Error {
  constructor(readonly kind: "duplicate" | "missing") {
    super(kind);
  }
}

function tagFromDocument(doc: FirestoreDocument): Tag {
  return tagSchema.parse({
    id: doc.name.split("/").at(-1),
    name: doc.fields.name?.stringValue,
    color: doc.fields.color?.stringValue,
  });
}

function writeDocument(
  name: string,
  fields: Record<string, string>,
  create = false,
): FirestoreWrite {
  return {
    update: {
      name,
      fields: Object.fromEntries(
        Object.entries(fields).map(([key, stringValue]) => [key, { stringValue }]),
      ),
    },
    ...(create ? { currentDocument: { exists: false } } : {}),
  };
}

/**
 * Opens a catalog for a UID already verified by the owner guard.
 * Storage and decoding errors propagate to the route as service failures.
 */
export function createTagRepository(db: Firestore, uid: string): TagRepository {
  const path = `/tagCatalogs/${firestoreOwnerKey(uid)}`;
  const root = db.documents + path;
  const tagPath = (id: string) => `${root}/tags/${id}`;

  async function reservation(name: string) {
    const hash = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(normalizeTagName(name)),
    );
    const key = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join(
      "",
    );
    return `${root}/names/${key}`;
  }

  async function initialize() {
    try {
      await db.request(path);
      return;
    } catch (error) {
      if (!(error instanceof FirestoreError) || error.status !== "NOT_FOUND") throw error;
    }

    // Keep the marker after the last deletion so an empty catalog never reseeds.
    await runFirestoreTransaction(db, async (get, writes) => {
      if (await get(root)) return;
      writes.push(writeDocument(root, { version: "1" }, true));
      for (const tag of starters) {
        const id = crypto.randomUUID();
        writes.push(
          writeDocument(tagPath(id), tag, true),
          writeDocument(await reservation(tag.name), { tagId: id }, true),
        );
      }
    });
  }

  return {
    async list() {
      await initialize();
      const documents = await listFirestoreCollection(db, `${path}/tags`);
      const tags = documents.map(tagFromDocument);
      return tags.toSorted((a, b) => a.name.localeCompare(b.name));
    },
    async create(input: CreateTag) {
      await initialize();
      const id = crypto.randomUUID();
      const namePath = await reservation(input.name);
      return runFirestoreTransaction(db, async (get, writes) => {
        // Reserve the name and create the tag together so competing writers cannot both succeed.
        if (await get(namePath)) throw new TagRepositoryError("duplicate");
        writes.push(
          writeDocument(tagPath(id), input, true),
          writeDocument(namePath, { tagId: id }, true),
        );
        return { id, ...input };
      });
    },
    async update(id: string, input: UpdateTag) {
      await initialize();
      return runFirestoreTransaction(db, async (get, writes) => {
        const doc = await get(tagPath(id));
        if (!doc) throw new TagRepositoryError("missing");
        const current = tagFromDocument(doc);
        const next = createTagSchema.parse({
          name: input.name ?? current.name,
          color: input.color ?? current.color,
        });
        const previousName = await reservation(current.name);
        const nextName = await reservation(next.name);
        if (previousName !== nextName) {
          if (await get(nextName)) throw new TagRepositoryError("duplicate");
          writes.push({ delete: previousName }, writeDocument(nextName, { tagId: id }, true));
        }
        writes.push(writeDocument(tagPath(id), next));
        return { id, ...next };
      });
    },
    async remove(id: string) {
      await initialize();
      // Keep the marker after the last deletion so an empty catalog never reseeds.
      await runFirestoreTransaction(db, async (get, writes) => {
        const doc = await get(tagPath(id));
        if (!doc) throw new TagRepositoryError("missing");
        writes.push(
          { delete: tagPath(id) },
          { delete: await reservation(tagFromDocument(doc).name) },
        );
      });
    },
  };
}
