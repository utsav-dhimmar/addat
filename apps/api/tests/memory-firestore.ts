import { z } from "@hono/zod-openapi";
import { FirestoreError } from "../src/firestore";
import type { Firestore, FirestoreDocument } from "../src/firestore.types";
import { firestoreDocumentSchema } from "../src/firestore.schemas";

const writesSchema = z.object({
  writes: z.array(
    z.union([
      z.object({
        update: firestoreDocumentSchema,
        currentDocument: z.object({ exists: z.literal(false) }).optional(),
      }),
      z.object({ delete: z.string() }),
    ]),
  ),
});
const querySchema = z.object({
  structuredQuery: z.object({
    from: z.tuple([z.object({ collectionId: z.literal("entries") })]),
    orderBy: z.tuple([
      z.object({
        field: z.object({ fieldPath: z.literal("__name__") }),
        direction: z.literal("ASCENDING"),
      }),
    ]),
    startAt: z.object({
      values: z.tuple([z.object({ referenceValue: z.string() })]),
      before: z.literal(true),
    }),
    endAt: z.object({
      values: z.tuple([z.object({ referenceValue: z.string() })]),
      before: z.literal(false),
    }),
  }),
});

export function memoryFirestore() {
  const documents = "projects/demo-addat/databases/(default)/documents";
  const data = new Map<string, FirestoreDocument>();
  const requests: string[] = [];
  let transaction = 0;
  let failCommit = false;
  const db: Firestore = {
    documents,
    async request(path, body) {
      requests.push(path);
      if (path === ":beginTransaction") return { transaction: String(++transaction) };
      if (path === ":rollback") return {};
      if (path === ":batchGet") {
        const { documents: names } = z.object({ documents: z.array(z.string()) }).parse(body);
        return names.map((name) => {
          const found = data.get(name);
          return found ? { found } : { missing: name };
        });
      }
      if (path === ":commit") {
        if (failCommit) {
          failCommit = false;
          throw new FirestoreError("ABORTED");
        }
        const { writes } = writesSchema.parse(body);
        for (const write of writes) {
          if ("update" in write) {
            if (write.currentDocument && data.has(write.update.name)) {
              throw new FirestoreError("ALREADY_EXISTS");
            }
            data.set(write.update.name, write.update);
          } else {
            data.delete(write.delete);
          }
        }
        return {};
      }
      if (path.startsWith("/planners/") && path.endsWith(":runQuery")) {
        const yearly = z
          .object({
            structuredQuery: z.object({
              from: z.tuple([z.object({ collectionId: z.literal("milestones") })]),
              where: z.object({
                fieldFilter: z.object({
                  field: z.object({ fieldPath: z.literal("year") }),
                  op: z.literal("EQUAL"),
                  value: z.object({ stringValue: z.string() }),
                }),
              }),
            }),
          })
          .safeParse(body);
        if (yearly.success) {
          const year = yearly.data.structuredQuery.where.fieldFilter.value.stringValue;
          const prefix = documents + path.slice(0, -9) + "/milestones/";
          return [...data.values()]
            .filter((doc) => doc.name.startsWith(prefix) && doc.fields.year?.stringValue === year)
            .map((document) => ({ document }));
        }
        const { structuredQuery: q } = z
          .object({
            transaction: z.string(),
            structuredQuery: z.object({
              from: z.tuple([z.object({ collectionId: z.string() })]),
              where: z
                .object({
                  compositeFilter: z.object({
                    filters: z.array(
                      z.object({
                        fieldFilter: z.object({ value: z.object({ stringValue: z.string() }) }),
                      }),
                    ),
                  }),
                })
                .optional(),
            }),
          })
          .parse(body);
        const prefix = documents + path.slice(0, -9) + "/" + q.from[0].collectionId + "/";
        const [start, end] =
          q.where?.compositeFilter.filters.map((f) => f.fieldFilter.value.stringValue) ?? [];
        return [...data.values()]
          .filter((d) => {
            const date = d.fields.date?.stringValue;
            return (
              d.name.startsWith(prefix) && (!start || (date && end && date >= start && date <= end))
            );
          })
          .map((document) => ({ document }));
      }
      if (path.endsWith(":runQuery")) {
        const { structuredQuery } = querySchema.parse(body);
        const prefix = `${documents}${path.slice(0, -":runQuery".length)}/entries/`;
        const from = structuredQuery.startAt.values[0].referenceValue;
        const to = structuredQuery.endAt.values[0].referenceValue;
        return [...data.keys()]
          .toSorted()
          .filter((name) => name.startsWith(prefix) && name >= from && name <= to)
          .map((name) => ({ document: data.get(name) }));
      }
      const collection = path.split("?")[0];
      if (collection?.endsWith("/habits") || collection?.endsWith("/tags")) {
        const prefix = documents + collection + "/";
        return {
          documents: [...data.values()].filter(
            (doc) => doc.name.startsWith(prefix) && !doc.name.slice(prefix.length).includes("/"),
          ),
        };
      }
      // Plain document GETs back the stored document or the provider's missing error.
      const found = data.get(documents + path);
      if (found) return found;
      throw new FirestoreError("NOT_FOUND");
    },
  };
  return {
    db,
    data,
    requests,
    failNextCommit() {
      failCommit = true;
    },
  };
}
