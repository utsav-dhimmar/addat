import { z } from "@hono/zod-openapi";
import { isoWeekLabel, weekDates, weekMonday } from "@repo/domain/iso-week";
import { changeOccurrence, occurrence, revise, weekdayOf } from "@repo/domain/planner";
import {
  exceptionSchema,
  planSchema,
  storedScheduleSchema,
  storedTaskSchema,
  weekTextSchema,
} from "@repo/schemas/planner";
import type {
  Exception,
  PlannerWrite,
  Schedule,
  StoredSchedule,
  StoredTask,
  Task,
} from "@repo/schemas/planner";
import { firestoreOwnerKey, readFirestoreDocuments, runFirestoreTransaction } from "../firestore";
import { firestoreDocumentSchema, transactionSchema } from "../firestore.schemas";
import type { Firestore, FirestoreDocument } from "../firestore.types";
import { availableTagIds, requireTagAssignment } from "../tags/tag-lookup";

export class PlannerError extends Error {
  constructor(readonly status: 400 | 404 | 409) {
    super("Planner write rejected");
  }
}

const queryRows = z.array(
  z.union([
    z.object({ document: firestoreDocumentSchema }),
    z.object({ readTime: z.string() }).strict(),
  ]),
);
const recordSchema = z.union([
  storedTaskSchema,
  exceptionSchema,
  z.strictObject({ deleted: z.literal(true), revision: z.int() }),
]);
function decode(doc: FirestoreDocument): unknown {
  return JSON.parse(doc.fields.data?.stringValue ?? "");
}
/** Dated changes are strictly increasing and all fall on the template's weekday. */
function ordered(s: StoredSchedule, points: readonly { date: string }[]) {
  return points.every(
    (t, i) => weekdayOf(t.date) === s.weekday && t.date > (points[i - 1]?.date ?? ""),
  );
}
function schedule(doc: FirestoreDocument) {
  const s = storedScheduleSchema.parse(decode(doc));
  // Live changes begin at the start date. Only a stop on that date leaves none.
  const begins = s.titles.length > 0 ? s.titles[0]?.date === s.start : s.stop !== null;
  if (
    !doc.name.endsWith("/" + s.id) ||
    !begins ||
    !ordered(s, s.titles) ||
    !ordered(s, s.tags) ||
    s.detached.some((d) => !ordered(s, d.titles) || !ordered(s, d.tags))
  )
    throw Error("Bad schedule");
  return s;
}
/** The schedule as shown to the owner. Portions detached by a stop are storage-only. */
function shown(s: StoredSchedule): Schedule {
  return {
    id: s.id,
    revision: s.revision,
    weekday: s.weekday,
    start: s.start,
    stop: s.stop,
    titles: s.titles,
    tags: s.tags,
  };
}
function matchRevision(current: number, requested: number) {
  if (current !== requested) throw new PlannerError(409);
}
const emptyText = { revision: 0, focus: "", notes: "" };

/** Bind all reads and transactions to the verified UID. */
export function plannerRepository(db: Firestore, uid: string) {
  const root = "/planners/" + firestoreOwnerKey(uid);
  const path = (collection: string, id: string) =>
    db.documents + root + "/" + collection + "/" + id;
  async function list(transaction: string, collectionId: string, range?: [string, string]) {
    const filters = range?.map((stringValue, i) => ({
      fieldFilter: {
        field: { fieldPath: "date" },
        op: i === 0 ? "GREATER_THAN_OR_EQUAL" : "LESS_THAN_OR_EQUAL",
        value: { stringValue },
      },
    }));
    const rows = queryRows.parse(
      await db.request(root + ":runQuery", {
        transaction,
        structuredQuery: {
          from: [{ collectionId }],
          ...(filters ? { where: { compositeFilter: { op: "AND", filters } } } : {}),
        },
      }),
    );
    return rows.flatMap((r) => ("document" in r ? [r.document] : []));
  }
  return {
    async read(date: string, today: string, timeZone: string) {
      const monday = weekMonday(date);
      const dates = weekDates(monday);
      const { transaction } = transactionSchema.parse(
        await db.request(":beginTransaction", { options: { readOnly: {} } }),
      );
      try {
        const name = path("weeks", monday);
        // Rollback must wait for every read, including when one fails early.
        const [week, templateRecords, taskRecords] = await Promise.allSettled([
          readFirestoreDocuments(db, [name], transaction),
          list(transaction, "templates"),
          list(transaction, "tasks", [monday, dates.at(-1) ?? monday]),
        ]);
        if (week.status === "rejected") throw week.reason;
        const doc = week.value.get(name);
        if (templateRecords.status === "rejected") throw templateRecords.reason;
        const templates = templateRecords.value.map(schedule);
        if (taskRecords.status === "rejected") throw taskRecords.reason;
        const tasks: Task[] = [];
        const exceptions = new Map<string, Exception>();
        for (const record of taskRecords.value) {
          const value = recordSchema.parse(decode(record));
          if ("deleted" in value) continue;
          const id = "id" in value ? value.id : value.templateId + "_" + value.date;
          if (
            record.name !== path("tasks", id) ||
            value.date !== record.fields.date?.stringValue ||
            !dates.includes(value.date)
          )
            throw Error("Bad task");
          if ("id" in value) tasks.push({ ...value, tagOverride: false });
          else exceptions.set(id, value);
        }
        for (const s of templates) {
          const day = dates[s.weekday - 1];
          if (!day) throw Error("Bad weekday");
          const item = occurrence(s, day, exceptions.get(s.id + "_" + day));
          if (item) tasks.push(item);
        }
        const listed = templates.filter((s) => !s.stop || (s.stop > today && s.stop > s.start));
        // One batched read decides which referenced tags still exist. A tag that
        // was deleted is left out; the read failing is a service error instead.
        const live = await availableTagIds(
          db,
          uid,
          [
            ...tasks.flatMap((t) => t.tagIds),
            ...listed.flatMap((s) => s.tags.flatMap((t) => t.tagIds)),
          ],
          transaction,
        );
        const keep = (tagIds: readonly string[]) => tagIds.filter((id) => live.has(id));
        return planSchema.parse({
          monday,
          dates,
          label: isoWeekLabel(date),
          today,
          timeZone,
          text: doc ? decode(doc) : emptyText,
          tasks: tasks
            .map((t) => ({ ...t, tagIds: keep(t.tagIds) }))
            .toSorted((a, b) => a.id.localeCompare(b.id)),
          templates: listed.map((s) => ({
            ...shown(s),
            tags: s.tags.map((t) => ({ date: t.date, tagIds: keep(t.tagIds) })),
          })),
        });
      } finally {
        await db.request(":rollback", { transaction });
      }
    },
    async write(w: PlannerWrite, today: () => string) {
      return runFirestoreTransaction(db, async (get, writes) => {
        const save = (name: string, data: { revision: number }, date?: string) => {
          writes.push({
            update: {
              name,
              fields: {
                data: { stringValue: JSON.stringify(data) },
                ...(date ? { date: { stringValue: date } } : {}),
              },
            },
          });
          return { revision: data.revision };
        };
        const load = async (id: string) => {
          const doc = await get(path("templates", id));
          if (!doc) throw new PlannerError(404);
          return schedule(doc);
        };
        // A supplied selection is checked against the owner's catalog inside this
        // transaction, and again on retry. An omitted one is never read.
        const assigned = (tagIds: readonly string[] | undefined) =>
          tagIds === undefined ? undefined : requireTagAssignment(db, get, uid, tagIds);
        if (w.kind === "text") {
          const name = path("weeks", w.id);
          const doc = await get(name);
          const old = doc ? weekTextSchema.parse(decode(doc)) : emptyText;
          matchRevision(old.revision, w.value.revision);
          return save(
            name,
            weekTextSchema.parse({ ...old, ...w.value, revision: old.revision + 1 }),
          );
        }
        if (w.kind === "create") {
          const { title, start, weekday } = w.value;
          const name = path("templates", w.id);
          if (await get(name)) throw new PlannerError(409);
          if (start < today() || weekdayOf(start) !== weekday) throw new PlannerError(400);
          await assigned(w.value.tagIds);
          const next: StoredSchedule = {
            id: w.id,
            revision: 1,
            start,
            weekday,
            titles: [{ date: start, title }],
            tags: w.value.tagIds?.length ? [{ date: start, tagIds: w.value.tagIds }] : [],
            detached: [],
            stop: null,
          };
          return save(name, next);
        }
        if (w.kind === "schedule") {
          const s = await load(w.id);
          matchRevision(s.revision, w.value.revision);
          const next = revise(s, w.value, today());
          if (!next) throw new PlannerError(400);
          await assigned(w.value.action === "setTags" ? w.value.tagIds : undefined);
          return save(path("templates", w.id), next);
        }
        const id = w.kind === "occurrence" ? w.id + "_" + w.date : w.id;
        const name = path("tasks", id);
        const doc = await get(name);
        const old = doc ? recordSchema.parse(decode(doc)) : undefined;
        if (w.kind === "occurrence") {
          const s = await load(w.id);
          matchRevision(s.revision, w.value.templateRevision);
          if (old && ("deleted" in old || "id" in old)) throw new PlannerError(409);
          matchRevision(old?.revision ?? 0, w.value.revision);
          const next = changeOccurrence(s, w.date, w.value, old);
          if (!next) throw new PlannerError(400);
          await assigned(w.value.action === "setTags" ? w.value.tagIds : undefined);
          return save(name, next, w.date);
        }
        const expected = Number(w.value.revision);
        if (!old && (id.includes("_") || w.kind === "delete" || expected !== 0))
          throw new PlannerError(404);
        if (old && "deleted" in old) throw new PlannerError(409);
        // An exception becomes a one-off with this save. It keeps the tags it
        // resolved to, as a one-off keeps its own, unless the request replaces them.
        let carried: string[] = [];
        if (old && !("id" in old)) {
          const s = await load(old.templateId);
          matchRevision(s.revision, Number(w.value.templateRevision));
          const item = occurrence(s, old.date, old);
          if (!item || item.templateId) throw new PlannerError(409);
          carried = item.tagIds;
        } else if (old) carried = old.tagIds;
        matchRevision(old?.revision ?? 0, expected);
        const revision = expected + 1;
        if (w.kind === "delete") {
          const marker = { deleted: true, revision };
          return save(name, marker);
        }
        await assigned(w.value.tagIds);
        const task: StoredTask = {
          ...w.value,
          id,
          revision,
          templateId: null,
          templateRevision: null,
          skipped: false,
          tagIds: w.value.tagIds ?? carried,
        };
        return save(name, task, task.date);
      });
    },
  };
}
