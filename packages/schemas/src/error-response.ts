import { z } from "zod";

export const errorResponseSchema = z
  .object({
    error: z.string().min(1),
    field: z
      .string()
      .min(1)
      .optional()
      .describe("The request field the error is about, when a single field is at fault."),
  })
  .meta({
    id: "ErrorResponse",
  });
