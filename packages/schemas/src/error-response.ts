import { z } from "zod";

export const errorResponseSchema = z.object({ error: z.string().min(1) }).meta({
  id: "ErrorResponse",
});
