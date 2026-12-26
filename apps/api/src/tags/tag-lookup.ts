import { firestoreOwnerKey, readFirestoreDocuments } from "../firestore";
import type { Firestore, FirestoreDocument } from "../firestore.types";

/** Document path of one owner's tag catalog, relative to the database's `documents` root. */
export function tagCatalogPath(uid: string) {
  return `/tagCatalogs/${firestoreOwnerKey(uid)}`;
}

/** Full document name of one tag. Assignment IDs arrive lowercase from `tagSelectionSchema`. */
function tagName(db: Firestore, uid: string, id: string) {
  return db.documents + tagCatalogPath(uid) + "/tags/" + id;
}

/** A supplied tag is not in the verified owner's catalog. Routes answer 400 naming `tagIds`. */
export class TagAssignmentError extends Error {
  constructor() {
    super("Tag unavailable");
  }
}

/**
 * The 400 body for an unavailable selection. `field` lets the SPA refresh its
 * catalog and keep the draft for review without parsing the message. The body
 * never says whether the ID exists, because it may belong to another owner.
 */
export const tagAssignmentResponse = {
  error: "A selected tag is no longer in your catalog. Refresh your tags and review the selection.",
  field: "tagIds",
} as const;

/**
 * Rejects an assignment that names a tag missing from the verified owner's catalog.
 * Reads through the parent transaction's own reader, so a retry after a conflict
 * re-checks and catches a tag deleted between attempts. Nothing is written when
 * it throws.
 * @throws {TagAssignmentError} If any supplied ID is missing from this owner's catalog.
 */
export async function requireTagAssignment(
  db: Firestore,
  get: (name: string) => Promise<FirestoreDocument | undefined>,
  uid: string,
  tagIds: readonly string[],
): Promise<void> {
  const found = await Promise.all(tagIds.map((id) => get(tagName(db, uid, id))));
  if (found.some((document) => !document)) throw new TagAssignmentError();
}

/**
 * The subset of `ids` present in the verified owner's catalog, read in one batch
 * and in first-seen order. An empty set of IDs makes no request.
 * @throws The storage failure unchanged. A failed lookup is a service error, never evidence that a tag was deleted.
 */
export async function availableTagIds(
  db: Firestore,
  uid: string,
  ids: Iterable<string>,
  transaction?: string,
): Promise<Set<string>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Set();
  const found = await readFirestoreDocuments(
    db,
    unique.map((id) => tagName(db, uid, id)),
    transaction,
  );
  return new Set(unique.filter((id) => found.has(tagName(db, uid, id))));
}
