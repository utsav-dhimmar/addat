import { healthResponseSchema } from "@repo/schemas/health-response";
import type { Context } from "hono";

export function getHealth(c: Context) {
  const body = healthResponseSchema.parse({
    status: "ok",
    service: "addat-api",
    timestamp: new Date().toISOString(),
  });
  return c.json(body, 200);
}
