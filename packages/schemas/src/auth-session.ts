import { z } from "zod";
import { errorResponseSchema } from "./error-response";

export const authSessionSchema = z
  .object({
    uid: z.string().min(1),
    email: z.email().optional(),
  })
  .meta({ id: "AuthSession" });

export type AuthSession = z.infer<typeof authSessionSchema>;

export const authErrorSchema = errorResponseSchema;

export type AuthError = z.infer<typeof authErrorSchema>;
