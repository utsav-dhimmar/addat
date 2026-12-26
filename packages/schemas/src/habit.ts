import { z } from "zod";
import { tagSelectionSchema } from "./tag";

export const habitDateSchema = z.iso.date();
export const habitIdSchema = z.uuid();
export const habitNameSchema = z.string().trim().min(1);
export const habitTargetSchema = z.number().positive();
export const quantityValueSchema = z.number().nonnegative();
/** Counts assignment edits only, so a tag draft cannot overwrite another and target edits leave it alone. */
export const tagRevisionSchema = z.int().nonnegative();

const assignment = {
  tagIds: tagSelectionSchema
    .optional()
    .describe("Omit to create the habit untagged. An empty array is also untagged."),
};

export const createHabitSchema = z
  .discriminatedUnion("type", [
    z.strictObject({ name: habitNameSchema, type: z.literal("boolean"), ...assignment }),
    z.strictObject({
      name: habitNameSchema,
      type: z.literal("quantity"),
      target: habitTargetSchema,
      ...assignment,
    }),
  ])
  .meta({ id: "CreateHabit" });

export const changeHabitSchema = z
  .discriminatedUnion("action", [
    z.strictObject({ action: z.literal("setTarget"), target: habitTargetSchema }),
    z.strictObject({ action: z.literal("archive") }),
    z.strictObject({
      action: z.literal("setTags"),
      tagIds: tagSelectionSchema.describe("Replaces the whole set. An empty array clears it."),
      tagRevision: tagRevisionSchema.describe(
        "The tagRevision last read for this habit. An older value is rejected with 409.",
      ),
    }),
  ])
  .meta({ id: "ChangeHabit" });

export const habitParamsSchema = z.object({ habitId: habitIdSchema });
export const entryParamsSchema = habitParamsSchema.extend({ date: habitDateSchema });

export const historyRangeSchema = z
  .object({ from: habitDateSchema, to: habitDateSchema })
  .refine(({ from, to }) => from <= to, { path: ["to"], message: "End date precedes start date" });

export const saveHabitEntrySchema = z
  .strictObject({ value: z.union([z.boolean(), quantityValueSchema]) })
  .meta({ id: "SaveHabitEntry" });

const habitSummary = z.object({
  id: habitIdSchema,
  name: habitNameSchema,
  startDate: habitDateSchema,
  archivedDate: habitDateSchema.nullable(),
  tagIds: tagSelectionSchema.describe("Assigned tags that are currently in the owner's catalog."),
  tagRevision: tagRevisionSchema,
});

export const targetRevisionSchema = z.object({
  effectiveDate: habitDateSchema,
  target: habitTargetSchema,
});

export const habitSummarySchema = z
  .discriminatedUnion("type", [
    habitSummary.extend({ type: z.literal("boolean") }),
    habitSummary.extend({
      type: z.literal("quantity"),
      target: habitTargetSchema,
      pendingTarget: targetRevisionSchema.nullable(),
    }),
  ])
  .meta({ id: "HabitSummary" });

const savedEntry = entryParamsSchema.extend({ complete: z.boolean() });

export const savedHabitEntrySchema = z
  .discriminatedUnion("type", [
    savedEntry.extend({ type: z.literal("boolean"), value: z.boolean() }),
    savedEntry.extend({
      type: z.literal("quantity"),
      value: quantityValueSchema,
      target: habitTargetSchema,
    }),
  ])
  .meta({ id: "SavedHabitEntry" });

export const habitListSchema = z
  .object({
    today: habitDateSchema,
    timeZone: z.string().min(1),
    habits: z.array(habitSummarySchema),
    todayEntries: z.array(savedHabitEntrySchema),
  })
  .meta({ id: "HabitList" });

export const habitHistorySchema = z
  .object({ entries: z.array(savedHabitEntrySchema) })
  .meta({ id: "HabitHistory" });

export type CreateHabit = z.infer<typeof createHabitSchema>;
export type ChangeHabit = z.infer<typeof changeHabitSchema>;
export type HistoryRange = z.infer<typeof historyRangeSchema>;
export type SaveHabitEntry = z.infer<typeof saveHabitEntrySchema>;
export type HabitSummary = z.infer<typeof habitSummarySchema>;
export type HabitList = z.infer<typeof habitListSchema>;
export type SavedHabitEntry = z.infer<typeof savedHabitEntrySchema>;
