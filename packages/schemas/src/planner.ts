import { z } from "zod";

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
export const scheduleSchema = z.strictObject({
  id: uuidSchema,
  revision,
  weekday,
  start: dateSchema,
  stop: dateSchema.nullable(),
  titles: z.array(z.strictObject({ date: dateSchema, title })).min(1),
});
export const createTemplateSchema = z.strictObject({
  revision: z.literal(0),
  weekday,
  start: dateSchema,
  title,
});
export const scheduleEditSchema = z.discriminatedUnion("action", [
  z.strictObject({ revision, date: dateSchema, action: z.literal("rename"), title }),
  z.strictObject({ revision, date: dateSchema, action: z.literal("stop") }),
]);
const source = { revision, templateRevision: revision };
export const exceptionSchema = z.strictObject({
  revision,
  date: dateSchema,
  templateId: uuidSchema,
  personal: title.nullable(),
  completed: title.nullable(),
  skipped: z.boolean(),
});
export const occurrenceEditSchema = z.discriminatedUnion("action", [
  z.strictObject({ ...source, action: z.literal("rename"), title }),
  z.strictObject({ ...source, action: z.literal("complete"), done: z.boolean() }),
  z.strictObject({ ...source, action: z.literal("skip"), skipped: z.boolean() }),
]);
export const saveTaskSchema = z.strictObject({
  revision,
  title,
  date: dateSchema,
  done: z.boolean(),
  templateRevision: revision.optional(),
});
export const deleteQuerySchema = z.strictObject({
  revision: z.string().regex(/^\d{1,15}$/),
  templateRevision: z
    .string()
    .regex(/^\d{1,15}$/)
    .optional(),
});
export const taskSchema = z.strictObject({
  id: taskIdSchema,
  revision,
  title,
  date: dateSchema,
  done: z.boolean(),
  templateId: uuidSchema.nullable(),
  templateRevision: revision.nullable(),
  skipped: z.boolean(),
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
