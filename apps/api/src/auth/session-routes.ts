import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { authSessionSchema } from "@repo/schemas/auth-session";
import { errorResponseSchema } from "@repo/schemas/error-response";
import { connectFirestore } from "../firestore";
import type { WorkerEnv } from "../worker-env";
import type { TokenVerifier } from "./owner-service";
import { recordOwnerSignOutAt } from "./owner-session-store";
import type { ReadSignOutAt } from "./owner-session-store";
import { requireOwner } from "./require-owner";
import { getSession } from "./session-handler";

const errorContent = { "application/json": { schema: errorResponseSchema } };
const authHeaders = {
  "Cache-Control": { schema: { type: "string" as const, enum: ["no-store"] } },
};
const authErrors = {
  401: {
    description: "Missing, invalid, or revoked ID token",
    content: errorContent,
    headers: authHeaders,
  },
  403: {
    description: "Valid ID token for another user",
    content: errorContent,
    headers: authHeaders,
  },
};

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
      headers: authHeaders,
    },
    ...authErrors,
    503: { description: "Authentication unavailable", content: errorContent, headers: authHeaders },
  },
});

const signOutOperation = createRoute({
  method: "post",
  path: "/auth/sign-out",
  operationId: "signOut",
  summary: "End the owner's sessions on all devices",
  security: [{ firebaseBearer: [] }],
  responses: {
    204: { description: "Sign-out recorded", headers: authHeaders },
    ...authErrors,
    503: {
      description: "Authentication or session storage unavailable",
      content: errorContent,
      headers: authHeaders,
    },
  },
});

export function createAuthSessionRoutes(
  verify?: TokenVerifier,
  readSignOutAt?: ReadSignOutAt,
  connect = connectFirestore,
) {
  const routes = new OpenAPIHono<WorkerEnv>();
  routes.use(
    "/auth/*",
    async (c, next) => {
      c.header("Cache-Control", "no-store");
      await next();
    },
    requireOwner(verify, readSignOutAt),
  );
  return routes.openapi(sessionOperation, getSession).openapi(signOutOperation, async (c) => {
    const seconds = Math.floor(Date.now() / 1000);
    try {
      await recordOwnerSignOutAt(c.env, await connect(c.env), c.get("authUser").uid, seconds);
      return c.body(null, 204);
    } catch {
      return c.json({ error: "Could not record sign-out" }, 503);
    }
  });
}

export const authSessionRoutes = createAuthSessionRoutes();
