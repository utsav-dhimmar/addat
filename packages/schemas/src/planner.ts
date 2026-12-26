import { z } from "zod";
import { tagSelectionSchema } from "./tag";

// First and last full ISO weeks representable by the shared UTC date helpers.
export const firstPlannerDate = "0100-01-05";
export const lastPlannerDate = "9999-12-26";
export const dateSchema = z.iso.date().refine((d) => d >= firstPlannerDate && d <= lastPlannerDate);
export const mondaySchema = dateSchema.refine((d) => new Date(d).getUTCDay() === 1);
export const uuidSchema = z.uuid();
export const taskIdSchema = z.union([
  uuidSchema,
  z
    .string()
    .regex(/^[\da-fA-F-]{36}_\d{4}-\d{2}-\d{2}$/)
    .refine(
      (id) =>
        uuidSchema.safeParse(id.slice(0, 36)).success && dateSchema.safeParse(id.slice(37)).success,
    ),
]);
const revision = z.int().nonnegative();
const line = z
  .string()
  .trim()
  .max(200)
  .regex(/^[^\r\n]*$/);
const title = line.min(1);
const notes = z.string().max(10000);
const weekday = z.int().min(1).max(7);
export const weekTextSchema = z.strictObject({ focus: line, notes, revision });
export const editTextSchema = z
  .strictObject({ revision, focus: line.optional(), notes: notes.optional() })
  .refine((v) => v.focus !== undefined || v.notes !== undefined);
const titleChange = z.strictObject({ date: dateSchema, title });
/** One change of a template's tag defaults. It replaces the whole set until the next change. */
const tagChange = z.strictObject({ date: dateSchema, tagIds: tagSelectionSchema });
export const scheduleSchema = z.strictObject({
  id: uuidSchema,
  revision,
  weekday,
  start: dateSchema,
  stop: dateSchema.nullable(),
  titles: z.array(titleChange).min(1),
  /** Dated tag defaults in date order. Empty until the first change, including for older templates. */
  tags: z.array(tagChange),
});
/** A portion of a schedule that a stop canceled. Only surviving tasks read it. */
const detachedSchema = z.strictObject({
  from: dateSchema,
  to: dateSchema.nullable(),
  titles: z.array(titleChange).min(1),
  tags: z.array(tagChange).min(1),
});
/** A schedule as stored. A stop can leave it without titles and detaches the rest for survivors. */
export const storedScheduleSchema = z.strictObject({
  ...scheduleSchema.shape,
  titles: z.array(titleChange),
  tags: z.array(tagChange).default([]),
  detached: z.array(detachedSchema).default([]),
});
export const createTemplateSchema = z.strictObject({
  revision: z.literal(0),
  weekday,
  start: dateSchema,
  title,
  tagIds: tagSelectionSchema.optional().describe("Omit to start the template untagged."),
});
export const scheduleEditSchema = z.discriminatedUnion("action", [
  z.strictObject({ revision, date: dateSchema, action: z.literal("rename"), title }),
  z.strictObject({ revision, date: dateSchema, action: z.literal("stop") }),
  z.strictObject({
    revision,
    date: dateSchema,
    action: z.literal("setTags"),
    tagIds: tagSelectionSchema.describe(
      "The template's tags from this date until the next tag change. Later title changes still apply.",
    ),
  }),
]);
const source = { revision, templateRevision: revision };
export const exceptionSchema = z.strictObject({
  revision,
  date: dateSchema,
  templateId: uuidSchema,
  personal: title.nullable(),
  completed: title.nullable(),
  /** The tags of this date alone. Null follows the template; an empty array stays empty until reset. */
  tags: tagSelectionSchema.nullable().default(null),
  /** The tags in effect when this date was completed. Null while it is open. */
  completedTags: tagSelectionSchema.nullable().default(null),
  skipped: z.boolean(),
});
export const occurrenceEditSchema = z.discriminatedUnion("action", [
  z.strictObject({ ...source, action: z.literal("rename"), title }),
  z.strictObject({ ...source, action: z.literal("complete"), done: z.boolean() }),
  z.strictObject({ ...source, action: z.literal("skip"), skipped: z.boolean() }),
  z.strictObject({
    ...source,
    action: z.literal("setTags"),
    tagIds: tagSelectionSchema.describe(
      "Replaces the tags of this date only. An empty array keeps the date untagged until reset.",
    ),
  }),
  z.strictObject({ ...source, action: z.literal("resetTags") }),
]);
export const saveTaskSchema = z.strictObject({
  revision,
  title,
  date: dateSchema,
  done: z.boolean(),
  templateRevision: revision.optional(),
  tagIds: tagSelectionSchema
    .optional()
    .describe(
      "Replaces the task's tags. Omit to keep the saved selection; an empty array clears it.",
    ),
});
export const deleteQuerySchema = z.strictObject({
  revision: z.string().regex(/^\d{1,15}$/),
  templateRevision: z
    .string()
    .regex(/^\d{1,15}$/)
    .optional(),
});
const taskFields = {
  id: taskIdSchema,
  revision,
  title,
  date: dateSchema,
  done: z.boolean(),
  templateId: uuidSchema.nullable(),
  templateRevision: revision.nullable(),
  skipped: z.boolean(),
};
/** A one-off task as stored. A record that predates assignment is untagged. */
export const storedTaskSchema = z.strictObject({
  ...taskFields,
  tagIds: tagSelectionSchema.default([]),
});
export const taskSchema = z.strictObject({
  ...taskFields,
  tagIds: tagSelectionSchema.describe(
    "The tags in effect on this date: the completion snapshot, the individual selection or the template's defaults.",
  ),
  tagOverride: z
    .boolean()
    .describe("True when this date has its own selection instead of following the template."),
});
export const planSchema = z.strictObject({
  monday: mondaySchema,
  dates: z.array(z.iso.date()).length(7),
  label: z.string(),
  today: dateSchema,
  timeZone: z.string().min(1),
  text: weekTextSchema,
  tasks: z.array(taskSchema),
  templates: z.array(scheduleSchema),
});
export const resultSchema = z.strictObject({ revision });
export type Plan = z.infer<typeof planSchema>;
export type Schedule = z.infer<typeof scheduleSchema>;
export type StoredSchedule = z.infer<typeof storedScheduleSchema>;
export type StoredTask = z.infer<typeof storedTaskSchema>;
export type ScheduleEdit = z.infer<typeof scheduleEditSchema>;
export type Exception = z.infer<typeof exceptionSchema>;
export type OccurrenceEdit = z.infer<typeof occurrenceEditSchema>;
export type Task = z.infer<typeof taskSchema>;
export type PlannerWrite =
  | { kind: "text"; id: string; value: z.infer<typeof editTextSchema> }
  | { kind: "task"; id: string; value: z.infer<typeof saveTaskSchema> }
  | { kind: "delete"; id: string; value: z.infer<typeof deleteQuerySchema> }
  | { kind: "create"; id: string; value: z.infer<typeof createTemplateSchema> }
  | { kind: "schedule"; id: string; value: ScheduleEdit }
  | { kind: "occurrence"; id: string; date: string; value: OccurrenceEdit };
