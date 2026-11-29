import { Hono } from "hono";
import { healthResponseSchema } from "@repo/schemas/health-response";

export const healthRoutes = new Hono().get("/health", (c) => {
  const body = healthResponseSchema.parse({
    status: "ok",
    service: "addat-api",
    timestamp: new Date().toISOString(),
  });
  return c.json(body);
});
