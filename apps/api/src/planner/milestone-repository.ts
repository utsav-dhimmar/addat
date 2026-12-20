import { z } from "@hono/zod-openapi";
import { milestoneSchema, milestoneYearSchema } from "@repo/schemas/milestone";
import type { SaveMilestone } from "@repo/schemas/milestone";
import { firestoreOwnerKey, runFirestoreTransaction } from "../firestore";
import { firestoreDocumentSchema } from "../firestore.schemas";
import type { Firestore, FirestoreDocument } from "../firestore.types";
import { PlannerError } from "./planner-repository";

const rows = z.array(
  z.union([
    z.object({ document: firestoreDocumentSchema }),
    z.strictObject({ readTime: z.string() }),
  ]),
);
const stored = z.union([
  milestoneSchema,
  z.strictObject({ deleted: z.literal(true), revision: z.int().positive() }),
]);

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
      const milestones = result.flatMap((row) => ("document" in row ? [decode(row.document)] : []));
      return milestoneYearSchema.parse({ year, today, timeZone, milestones });
    },
    async write(id: string, change: SaveMilestone | { deleted: true; revision: number }) {
      return runFirestoreTransaction(db, async (get, writes) => {
        const name = path(id);
        const doc = await get(name);
        const old = doc ? decode(doc) : undefined;
        if (!old && ("deleted" in change || change.revision !== 0)) throw new PlannerError(404);
        if ((old && "deleted" in old) || (old?.revision ?? 0) !== change.revision)
          throw new PlannerError(409);
        if (
          old &&
          "year" in change &&
          old.year !== change.year &&
          (old.title !== change.title || old.notes !== change.notes || old.done !== change.done)
        )
          throw new PlannerError(400);
        const revision = change.revision + 1;
        // Omit the year on deletion so the marker never appears in a year's query.
        const item =
          "deleted" in change
            ? { deleted: true, revision }
            : milestoneSchema.parse({ ...change, id, revision });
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
