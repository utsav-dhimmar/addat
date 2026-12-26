import { z } from "@hono/zod-openapi";
import { milestoneYearSchema, storedMilestoneSchema } from "@repo/schemas/milestone";
import type { SaveMilestone } from "@repo/schemas/milestone";
import { firestoreOwnerKey, runFirestoreTransaction } from "../firestore";
import { firestoreDocumentSchema } from "../firestore.schemas";
import type { Firestore, FirestoreDocument } from "../firestore.types";
import { availableTagIds, requireTagAssignment } from "../tags/tag-lookup";
import { PlannerError } from "./planner-repository";

const rows = z.array(
  z.union([
    z.object({ document: firestoreDocumentSchema }),
    z.strictObject({ readTime: z.string() }),
  ]),
);
const stored = z.union([
  storedMilestoneSchema,
  z.strictObject({ deleted: z.literal(true), revision: z.int().positive() }),
]);
/** Selections are sets, so two are equal when they hold the same IDs in any order. */
const sameTags = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id) => b.includes(id));

export function milestoneRepository(db: Firestore, uid: string) {
  const root = "/planners/" + firestoreOwnerKey(uid);
  const path = (id: string) => db.documents + root + "/milestones/" + id;
  function decode(doc: FirestoreDocument) {
    const item = stored.parse(JSON.parse(doc.fields.data?.stringValue ?? ""));
    if ("deleted" in item) return item;
    if (doc.name !== path(item.id) || doc.fields.year?.stringValue !== item.year)
      throw Error("Invalid milestone");
    return item;
  }
  return {
    async read(year: string, today: string, timeZone: string) {
      const result = rows.parse(
        await db.request(root + ":runQuery", {
          structuredQuery: {
            from: [{ collectionId: "milestones" }],
            where: {
              fieldFilter: {
                field: { fieldPath: "year" },
                op: "EQUAL",
                value: { stringValue: year },
              },
            },
          },
        }),
      );
      const items = result.flatMap((row) => ("document" in row ? [decode(row.document)] : []));
      // One batched read leaves out tags that were deleted. A failed read is a service error instead.
      const live = await availableTagIds(
        db,
        uid,
        items.flatMap((item) => ("deleted" in item ? [] : item.tagIds)),
      );
      const milestones = items.flatMap((item) =>
        "deleted" in item ? [] : [{ ...item, tagIds: item.tagIds.filter((id) => live.has(id)) }],
      );
      return milestoneYearSchema.parse({ year, today, timeZone, milestones });
    },
    async write(id: string, change: SaveMilestone | { deleted: true; revision: number }) {
      return runFirestoreTransaction(db, async (get, writes, transaction) => {
        const name = path(id);
        const doc = await get(name);
        const old = doc ? decode(doc) : undefined;
        if (!old && ("deleted" in change || change.revision !== 0)) throw new PlannerError(404);
        if ((old && "deleted" in old) || (old?.revision ?? 0) !== change.revision)
          throw new PlannerError(409);
        // A supplied selection is checked against the owner's catalog inside this transaction.
        // An omitted one keeps the saved selection and is never read.
        if (!("deleted" in change) && change.tagIds !== undefined)
          await requireTagAssignment(db, get, uid, change.tagIds);
        if (old && "year" in change && old.year !== change.year) {
          if (old.title !== change.title || old.notes !== change.notes || old.done !== change.done)
            throw new PlannerError(400);
          if (change.tagIds !== undefined && !sameTags(change.tagIds, old.tagIds)) {
            // Deleted references are inert. Echoing the visible selection still preserves it.
            const live = await availableTagIds(db, uid, old.tagIds, transaction);
            if (!sameTags(change.tagIds, [...live])) throw new PlannerError(400);
          }
        }
        const revision = change.revision + 1;
        // Omit the year on deletion so the marker never appears in a year's query.
        const item =
          "deleted" in change
            ? { deleted: true, revision }
            : storedMilestoneSchema.parse({
                ...change,
                id,
                revision,
                tagIds: change.tagIds ?? (old && "year" in old ? old.tagIds : []),
              });
        writes.push({
          update: {
            name,
            fields: {
              data: { stringValue: JSON.stringify(item) },
              ...("year" in item ? { year: { stringValue: item.year } } : {}),
            },
          },
        });
        return { revision };
      });
    },
  };
}
