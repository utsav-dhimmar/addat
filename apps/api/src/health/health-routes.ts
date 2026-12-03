import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { healthResponseSchema } from "@repo/schemas/health-response";
import { getHealth } from "./health-handler";

const healthOperation = createRoute({
  method: "get",
  path: "/health",
  operationId: "getHealth",
  summary: "Check service health",
  security: [],
  responses: {
    200: {
      description: "Service is healthy",
      content: { "application/json": { schema: healthResponseSchema } },
    },
  },
});

export const healthRoutes = new OpenAPIHono().openapi(healthOperation, getHealth);
