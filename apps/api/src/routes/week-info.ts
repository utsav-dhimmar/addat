import { Hono } from "hono";
import { isoWeek } from "@repo/domain/iso-week";
import { weekInfoQuerySchema, weekInfoResponseSchema } from "@repo/schemas/week-info";

export const weekInfoRoutes = new Hono().get("/week-info", (c) => {
  const query = weekInfoQuerySchema.safeParse({ date: c.req.query("date") });

  if (!query.success) {
    return c.json({ error: "Invalid query: 'date' must be an ISO date (YYYY-MM-DD)" }, 400);
  }

  const week = isoWeek(query.data.date);
  const body = weekInfoResponseSchema.parse({ date: query.data.date, ...week });
  return c.json(body);
});
