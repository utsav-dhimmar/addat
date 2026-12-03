import { z } from "zod";

/** Query accepted by `GET /api/week-info`. */
export const weekInfoQuerySchema = z.object({
  date: z.iso.date(),
});

export type WeekInfoQuery = z.infer<typeof weekInfoQuerySchema>;

/** Response returned by `GET /api/week-info`. */
export const weekInfoResponseSchema = z
  .object({
    date: z.iso.date(),
    weekNumber: z.number().int().min(1).max(53),
    weekYear: z.number().int(),
    label: z.string().regex(/^\d{4}-W\d{2}$/),
  })
  .meta({ id: "WeekInfo" });

export type WeekInfoResponse = z.infer<typeof weekInfoResponseSchema>;
