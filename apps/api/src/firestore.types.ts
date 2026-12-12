import type { z } from "@hono/zod-openapi";
import type { firestoreDocumentSchema, firestorePageSchema } from "./firestore.schemas";

/** A stored document after validation: a resource name and string-only fields. */
export type FirestoreDocument = z.infer<typeof firestoreDocumentSchema>;

/** One page of a collection listing after validation. */
export type FirestorePage = z.infer<typeof firestorePageSchema>;

/**
 * Authenticated Firestore REST transport bound to one project's documents.
 * Paths are relative to `documents`, and each operation validates its own
 * response because the payload shape differs per operation.
 */
export interface Firestore {
  documents: string;
  request(path: string, body?: object): Promise<unknown>;
}

/**
 * A write submitted inside a transaction.
 * - `update` writes string fields and refuses to overwrite an existing document when `currentDocument` is set.
 * - `delete` removes the named document.
 */
export type FirestoreWrite =
  | {
      update: { name: string; fields: Record<string, { stringValue: string }> };
      currentDocument?: { exists: false };
    }
  | { delete: string };
