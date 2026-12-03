import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { errorResponseSchema } from "@repo/schemas/error-response";
import { weekInfoQuerySchema, weekInfoResponseSchema } from "@repo/schemas/week-info";
import { getWeekInfo } from "./week-info-handler";

const weekInfoOperation = createRoute({
  method: "get",
  path: "/week-info",
  operationId: "getWeekInfo",
  summary: "Resolve the ISO week for a date",
  security: [],
  request: { query: weekInfoQuerySchema },
  responses: {
    200: {
      description: "ISO week information",
      content: { "application/json": { schema: weekInfoResponseSchema } },
    },
    400: {
      description: "Missing or invalid date",
      content: { "application/json": { schema: errorResponseSchema } },
    },
  },
});

export const weekInfoRoutes = new OpenAPIHono().openapi(
  weekInfoOperation,
  (c) => getWeekInfo(c, c.req.valid("query")),
  (result, c) => {
    if (result.success) return;

    // Hono validates repeated keys as arrays. This endpoint uses the first date.
    const query = weekInfoQuerySchema.safeParse({ date: c.req.query("date") });
    if (query.success) return getWeekInfo(c, query.data);
    return c.json({ error: "Invalid query: 'date' must be an ISO date (YYYY-MM-DD)" }, 400);
  },
);
