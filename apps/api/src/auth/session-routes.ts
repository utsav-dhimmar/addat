import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { authSessionSchema } from "@repo/schemas/auth-session";
import { errorResponseSchema } from "@repo/schemas/error-response";
import type { WorkerEnv } from "../worker-env";
import type { TokenVerifier } from "./owner-service";
import { requireOwner } from "./require-owner";
import { getSession } from "./session-handler";

const errorContent = { "application/json": { schema: errorResponseSchema } };

const sessionOperation = createRoute({
  method: "get",
  path: "/auth/session",
  operationId: "getAuthSession",
  summary: "Get the verified planner session",
  security: [{ firebaseBearer: [] }],
  responses: {
    200: {
      description: "Verified allowlisted user",
      content: { "application/json": { schema: authSessionSchema } },
    },
    401: { description: "Missing or invalid ID token", content: errorContent },
    403: { description: "Valid ID token for another user", content: errorContent },
    503: { description: "Authentication configuration unavailable", content: errorContent },
  },
});

export function createAuthSessionRoutes(verify?: TokenVerifier) {
  const routes = new OpenAPIHono<WorkerEnv>();
  routes.use("/auth/*", requireOwner(verify));
  return routes.openapi(sessionOperation, getSession);
}

export const authSessionRoutes = createAuthSessionRoutes();
