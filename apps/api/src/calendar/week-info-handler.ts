import { weekInfoResponseSchema } from "@repo/schemas/week-info";
import type { WeekInfoQuery } from "@repo/schemas/week-info";
import type { Context } from "hono";
import { resolveWeekInfo } from "./week-info-service";

export function getWeekInfo(c: Context, query: WeekInfoQuery) {
  return c.json(weekInfoResponseSchema.parse(resolveWeekInfo(query)), 200);
}
