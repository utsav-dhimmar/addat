import { z } from "@hono/zod-openapi";

/**
 * Worker-only validators for the Firestore REST API.
 *
 * These decode a private storage format, not a public contract, so they stay
 * with the adapter that makes the requests. Public request and response
 * validation lives in `@repo/schemas`.
 *
 * Storage assumptions:
 * - This app writes string values only, so `fields` is required and every
 *   entry must be `{ stringValue }`. A document without fields or with another
 *   value type fails validation.
 * - Error envelopes are read only for their status string, which the adapter
 *   uses to classify failures.
 */

/** Success payload of the OAuth token endpoint for the service-account assertion. */
export const oauthTokenSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.int().positive().catch(0),
});

/** Firestore error envelope. Only the status is kept because it is safe to classify. */
export const firestoreErrorSchema = z.object({ error: z.object({ status: z.string() }) });

/** A document as this app stores it: a resource name plus string-only fields. */
export const firestoreDocumentSchema = z.object({
  name: z.string(),
  fields: z.record(z.string(), z.object({ stringValue: z.string() })),
});

/** One `:batchGet` row: the requested document, or a marker naming a missing one. */
export const batchGetRowSchema = z.union([
  z.object({ found: firestoreDocumentSchema }),
  z.object({ missing: z.string() }),
]);

/** Full `:batchGet` response with one row per requested document name. */
export const batchGetResponseSchema = z.array(batchGetRowSchema);

/** Success payload of `:beginTransaction`; the opaque ID scopes later reads and the commit. */
export const transactionSchema = z.object({ transaction: z.string() });

/** One page of a collection listing. An absent `documents` list is an empty page and an absent `nextPageToken` marks the last page. */
export const firestorePageSchema = z.object({
  documents: z.array(firestoreDocumentSchema).optional(),
  nextPageToken: z.string().optional(),
});
