import { z } from "zod";

/**
 * Payload of `GET /api/health`. The API produces this shape and the web app
 * validates it against the same schema — Zod is the single source of truth.
 */
export const healthResponseSchema = z
  .object({
    status: z.literal("ok"),
    service: z.string().min(1),
    timestamp: z.iso.datetime(),
  })
  .meta({ id: "HealthResponse" });

export type HealthResponse = z.infer<typeof healthResponseSchema>;
