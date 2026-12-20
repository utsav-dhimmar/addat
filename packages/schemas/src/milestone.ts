import { z } from "zod";

export const firstYear = "0100";
export const lastYear = "9999";
export const yearSchema = z.string().regex(/^(?!00)\d{4}$/);
export const milestoneQuerySchema = z.strictObject({ year: yearSchema.optional() });
export const milestoneParamsSchema = z.strictObject({ milestoneId: z.uuid() });
export const removeMilestoneSchema = z.strictObject({
  revision: z.string().regex(/^[1-9]\d{0,14}$/),
});
const savedRevision = z.int().positive().max(999999999999999);
export const milestoneResultSchema = z.strictObject({ revision: savedRevision });

const fields = {
  year: yearSchema,
  title: z
    .string()
    .regex(/^[^\r\n]+$/)
    .trim()
    .min(1)
    .max(200),
  notes: z.string().max(10000),
  targetDate: z.iso
    .date()
    .nullable()
    .describe("A date within the milestone year, or null to leave it undated."),
  done: z.boolean(),
};
function matchesYear(value: { year: string; targetDate: string | null }) {
  return value.targetDate === null || value.targetDate.startsWith(value.year + "-");
}
const dateIssue = { path: ["targetDate"], message: "Choose a date within this year." };
export const saveMilestoneSchema = z
  .strictObject({
    ...fields,
    revision: z
      .int()
      .nonnegative()
      .max(999999999999998)
      .describe("Zero to create, otherwise the current revision."),
  })
  .refine(matchesYear, dateIssue);
export const milestoneSchema = z
  .strictObject({ ...fields, id: z.uuid(), revision: savedRevision })
  .refine(matchesYear, dateIssue);
export const milestoneYearSchema = z
  .strictObject({
    year: yearSchema,
    today: z.iso.date(),
    timeZone: z.string().min(1),
    milestones: z.array(milestoneSchema),
  })
  .refine(
    ({ year, milestones }) =>
      milestones.every((item) => item.year === year) &&
      new Set(milestones.map((item) => item.id)).size === milestones.length,
  );
export type Milestone = z.infer<typeof milestoneSchema>;
export type MilestoneYear = z.infer<typeof milestoneYearSchema>;
export type SaveMilestone = z.infer<typeof saveMilestoneSchema>;
