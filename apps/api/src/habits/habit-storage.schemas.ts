import { z } from "@hono/zod-openapi";
import { tagSelectionSchema } from "@repo/schemas/tag";
import {
  habitDateSchema,
  habitIdSchema,
  habitNameSchema,
  tagRevisionSchema,
  targetRevisionSchema,
} from "@repo/schemas/habit";
import { firestoreDocumentSchema } from "../firestore.schemas";
import type { FirestoreDocument } from "../firestore.types";

/**
 * Worker-only validators for persisted habit records.
 *
 * Storage assumptions:
 * - A habit definition is stored as JSON in the single string field `data` and
 *   reuses the public ID, name, date and target schemas, so storage can never
 *   hold a value the contract would reject.
 * - A record written before tag assignment has neither `tagIds` nor
 *   `tagRevision`. Both are absent together and read as untagged at revision
 *   zero; a present but malformed value fails the record.
 * - An entry is stored the same way, in a document named after its date inside
 *   the habit's `entries` subcollection.
 *
 * A record that is missing its payload, holds invalid JSON or falls outside
 * these shapes fails the whole operation instead of being skipped.
 */

const habitBase = z.object({
  id: habitIdSchema,
  name: habitNameSchema,
  startDate: habitDateSchema,
  archivedDate: habitDateSchema.nullable(),
  tagIds: tagSelectionSchema.default([]),
  tagRevision: tagRevisionSchema.default(0),
});

/** A stored habit definition. A quantity habit keeps every target revision ordered by effective date. */
export const habitDefinitionSchema = z.discriminatedUnion("type", [
  habitBase.extend({ type: z.literal("boolean") }),
  habitBase.extend({ type: z.literal("quantity"), targets: z.array(targetRevisionSchema).min(1) }),
]);

/** Rows of an entry-range `:runQuery`. A row whose `document` is absent carries no entry. */
export const entryQueryResultSchema = z.array(
  z.object({ document: firestoreDocumentSchema.optional() }),
);

/**
 * Reads the JSON payload of a habit or entry document without checking its shape.
 * @throws If the `data` field is missing or is not valid JSON.
 */
export function decodeHabitData(document: FirestoreDocument): unknown {
  const data = document.fields.data?.stringValue;
  if (data === undefined) throw new Error("Missing Firestore habit data");
  return JSON.parse(data);
}
