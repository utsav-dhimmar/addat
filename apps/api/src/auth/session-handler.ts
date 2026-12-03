import { authSessionSchema } from "@repo/schemas/auth-session";
import type { Context } from "hono";
import type { WorkerEnv } from "../worker-env";

export function getSession(c: Context<WorkerEnv>) {
  return c.json(authSessionSchema.parse(c.get("authUser")), 200);
}
