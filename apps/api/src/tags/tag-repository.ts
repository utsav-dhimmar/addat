import { createTagSchema, normalizeTagName, tagSchema } from "@repo/schemas/tag";
import type { CreateTag, Tag, UpdateTag } from "@repo/schemas/tag";
import { z } from "@hono/zod-openapi";
import { FirestoreError, firestoreDocumentSchema, runFirestoreTransaction } from "./firestore";
import type { Firestore, FirestoreDocument, FirestoreWrite } from "./firestore";

const pageSchema = z.object({
  documents: z.array(firestoreDocumentSchema).optional(),
  nextPageToken: z.string().optional(),
});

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

/** An owner-scoped catalog. All operations initialize starter tags on first access. */
export interface TagRepository {
  /** Returns all persisted tags, ordered by display name. */
  list(): Promise<Tag[]>;
  /**
   * Reserves the normalized name and returns the new tag.
   * @throws {TagRepositoryError} If the name is in use.
   */
  create(input: CreateTag): Promise<Tag>;
  /**
   * Applies the supplied fields while preserving the tag ID.
   * @throws {TagRepositoryError} If the tag is missing or the name is in use.
   */
  update(id: string, input: UpdateTag): Promise<Tag>;
  /**
   * Releases the name for reuse.
   * @throws {TagRepositoryError} If the tag is missing.
   */
  remove(id: string): Promise<void>;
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
  // Encode the UID without path separators or collisions between literal and escaped bytes.
  const ownerId = btoa(String.fromCharCode(...new TextEncoder().encode(uid)))
    .replaceAll("/", "_")
    .replaceAll("+", "-")
    .replace(/=+$/, "");
  const path = `/tagCatalogs/${ownerId}`;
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
      const tags: Tag[] = [];
      let pageToken: string | undefined;
      do {
        const query = new URLSearchParams({ pageSize: "100" });
        if (pageToken) query.set("pageToken", pageToken);
        const page = pageSchema.parse(await db.request(`${path}/tags?${query}`));
        tags.push(...(page.documents ?? []).map(tagFromDocument));
        pageToken = page.nextPageToken;
      } while (pageToken);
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
