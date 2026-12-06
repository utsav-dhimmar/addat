import { z } from "@hono/zod-openapi";
import { habitCompletion, nextCalendarDate, targetForDate } from "@repo/domain/habit-tracking";
import {
  habitDateSchema,
  habitIdSchema,
  habitNameSchema,
  saveHabitEntrySchema,
  targetRevisionSchema,
} from "@repo/schemas/habit";
import type {
  ChangeHabit,
  CreateHabit,
  HabitSummary,
  HistoryRange,
  SavedHabitEntry,
  SaveHabitEntry,
} from "@repo/schemas/habit";
import {
  firestoreDocumentSchema,
  firestoreOwnerKey,
  readFirestoreDocuments,
  runFirestoreTransaction,
} from "../firestore";
import type { Firestore, FirestoreDocument, FirestoreWrite } from "../firestore";

const habitBase = z.object({
  id: habitIdSchema,
  name: habitNameSchema,
  startDate: habitDateSchema,
  archivedDate: habitDateSchema.nullable(),
});
const definitionSchema = z.discriminatedUnion("type", [
  habitBase.extend({ type: z.literal("boolean") }),
  habitBase.extend({ type: z.literal("quantity"), targets: z.array(targetRevisionSchema).min(1) }),
]);
const pageSchema = z.object({
  documents: z.array(firestoreDocumentSchema).optional(),
  nextPageToken: z.string().optional(),
});
const queryResultSchema = z.array(z.object({ document: firestoreDocumentSchema.optional() }));

type HabitDefinition = z.infer<typeof definitionSchema>;
type OwnerDate = () => string;

export class HabitRepositoryError extends Error {
  constructor(readonly kind: "missing" | "invalidDate" | "invalidValue" | "archived") {
    super(kind);
  }
}

function documentData(document: FirestoreDocument): unknown {
  const data = document.fields.data?.stringValue;
  if (data === undefined) throw new Error("Missing Firestore habit data");
  return JSON.parse(data);
}

function readDefinition(document: FirestoreDocument | undefined) {
  if (!document) throw new HabitRepositoryError("missing");
  return definitionSchema.parse(documentData(document));
}

function writeDocument(name: string, data: object, create = false): FirestoreWrite {
  return {
    update: { name, fields: { data: { stringValue: JSON.stringify(data) } } },
    ...(create ? { currentDocument: { exists: false } } : {}),
  };
}

function requiredTarget(habit: Extract<HabitDefinition, { type: "quantity" }>, date: string) {
  const target = targetForDate(habit.targets, date);
  if (target === undefined) throw new Error("Missing habit target");
  return target;
}

function summarize(habit: HabitDefinition, today: string): HabitSummary {
  const { id, name, startDate, archivedDate } = habit;
  if (habit.type === "boolean") return { id, name, startDate, archivedDate, type: "boolean" };
  return {
    id,
    name,
    startDate,
    archivedDate,
    type: "quantity",
    target: requiredTarget(habit, archivedDate ?? today),
    pendingTarget: archivedDate
      ? null
      : (habit.targets.find((target) => target.effectiveDate > today) ?? null),
  };
}

function score(habit: HabitDefinition, date: string, { value }: SaveHabitEntry): SavedHabitEntry {
  if (habit.type === "boolean" && typeof value === "boolean") {
    return {
      habitId: habit.id,
      date,
      type: "boolean",
      value,
      complete: habitCompletion(value) === true,
    };
  }
  if (habit.type === "quantity" && typeof value === "number") {
    const target = requiredTarget(habit, date);
    return {
      habitId: habit.id,
      date,
      type: "quantity",
      value,
      target,
      complete: habitCompletion(value, target) === true,
    };
  }
  throw new Error("Stored value does not match the habit type");
}

function ensureEditable(habit: HabitDefinition, date: string, today: string) {
  if (date < habit.startDate || date > today || (habit.archivedDate && date > habit.archivedDate)) {
    throw new HabitRepositoryError("invalidDate");
  }
}

export function createHabitRepository(db: Firestore, uid: string) {
  const collection = `/habitTrackers/${firestoreOwnerKey(uid)}/habits`;
  const habitPath = (id: string) => `${db.documents}${collection}/${id}`;
  const entryPath = (id: string, date: string) => `${habitPath(id)}/entries/${date}`;

  return {
    async list(today: string) {
      const habits: HabitDefinition[] = [];
      let pageToken: string | undefined;
      do {
        const query = new URLSearchParams({ pageSize: "100" });
        if (pageToken) query.set("pageToken", pageToken);
        const page = pageSchema.parse(await db.request(`${collection}?${query}`));
        habits.push(...(page.documents ?? []).map(readDefinition));
        pageToken = page.nextPageToken;
      } while (pageToken);
      habits.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
      const active = habits.filter((habit) => !habit.archivedDate);
      const entries = active.length
        ? await readFirestoreDocuments(
            db,
            active.map((habit) => entryPath(habit.id, today)),
          )
        : new Map<string, FirestoreDocument>();
      const todayEntries = active.flatMap((habit) => {
        const entry = entries.get(entryPath(habit.id, today));
        return entry ? [score(habit, today, saveHabitEntrySchema.parse(documentData(entry)))] : [];
      });
      return { habits: habits.map((habit) => summarize(habit, today)), todayEntries };
    },
    async create(input: CreateHabit, today: OwnerDate) {
      const id = crypto.randomUUID();
      return runFirestoreTransaction(db, async (_get, writes) => {
        const startDate = today();
        const base = { id, name: input.name, startDate, archivedDate: null };
        const habit: HabitDefinition =
          input.type === "quantity"
            ? {
                ...base,
                type: "quantity",
                targets: [{ effectiveDate: startDate, target: input.target }],
              }
            : { ...base, type: "boolean" };
        writes.push(writeDocument(habitPath(id), habit, true));
        return summarize(habit, startDate);
      });
    },
    async save(id: string, date: string, input: SaveHabitEntry, today: OwnerDate) {
      return runFirestoreTransaction(db, async (get, writes) => {
        const habit = readDefinition(await get(habitPath(id)));
        ensureEditable(habit, date, today());
        if (
          habit.type === "boolean"
            ? typeof input.value !== "boolean"
            : typeof input.value !== "number"
        ) {
          throw new HabitRepositoryError("invalidValue");
        }
        const entry = score(habit, date, input);
        writes.push(writeDocument(entryPath(id, date), input));
        return entry;
      });
    },
    async history(id: string, { from, to }: HistoryRange) {
      const definition = habitPath(id);
      const docs = await readFirestoreDocuments(db, [definition]);
      const habit = readDefinition(docs.get(definition));
      const rows = queryResultSchema.parse(
        await db.request(`${collection}/${id}:runQuery`, {
          structuredQuery: {
            from: [{ collectionId: "entries" }],
            orderBy: [{ field: { fieldPath: "__name__" }, direction: "ASCENDING" }],
            startAt: { values: [{ referenceValue: entryPath(id, from) }], before: true },
            endAt: { values: [{ referenceValue: entryPath(id, to) }], before: false },
          },
        }),
      );
      return rows.flatMap(({ document }) => {
        if (!document) return [];
        const date = habitDateSchema.parse(document.name.split("/").at(-1));
        return [score(habit, date, saveHabitEntrySchema.parse(documentData(document)))];
      });
    },
    async clear(id: string, date: string, today: OwnerDate) {
      await runFirestoreTransaction(db, async (get, writes) => {
        const habit = readDefinition(await get(habitPath(id)));
        ensureEditable(habit, date, today());
        writes.push({ delete: entryPath(id, date) });
      });
    },
    async change(id: string, change: ChangeHabit, today: OwnerDate) {
      return runFirestoreTransaction(db, async (get, writes) => {
        const path = habitPath(id);
        const habit = readDefinition(await get(path));
        const date = today();
        if (change.action === "archive") {
          if (habit.archivedDate) return summarize(habit, date);
          const archived = { ...habit, archivedDate: date };
          writes.push(writeDocument(path, archived));
          return summarize(archived, date);
        }
        if (habit.archivedDate) throw new HabitRepositoryError("archived");
        if (habit.type !== "quantity") throw new HabitRepositoryError("invalidValue");
        const effectiveDate = nextCalendarDate(date);
        const targets = habit.targets.filter(
          (revision) => revision.effectiveDate !== effectiveDate,
        );
        if (change.target !== requiredTarget(habit, date)) {
          targets.push({ effectiveDate, target: change.target });
          targets.sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
        }
        const revised = { ...habit, targets };
        writes.push(writeDocument(path, revised));
        return summarize(revised, date);
      });
    },
  };
}

export type HabitRepository = ReturnType<typeof createHabitRepository>;
