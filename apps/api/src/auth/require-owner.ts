import { createMiddleware } from "hono/factory";
import type { WorkerEnv } from "../worker-env";
import { authorizeOwner } from "./owner-service";
import type { TokenVerifier } from "./owner-service";
import { readOwnerSignOutAt } from "./owner-session-store";
import type { ReadSignOutAt } from "./owner-session-store";
import { verifyFirebaseToken } from "./verify-token";

export function requireOwner(
  verify: TokenVerifier = verifyFirebaseToken,
  readSignOutAt: ReadSignOutAt = readOwnerSignOutAt,
) {
  return createMiddleware<WorkerEnv>(async (c, next) => {
    const projectId = c.env?.FIREBASE_PROJECT_ID;
    const allowedUid = c.env?.ALLOWED_FIREBASE_UID;
    if (!projectId || !allowedUid) return c.json({ error: "Authentication unavailable" }, 503);

    const header = c.req.header("Authorization");
    const match = /^Bearer ([^\s]+)$/.exec(header ?? "");
    if (!match?.[1]) return c.json({ error: "Unauthorized" }, 401);

    const result = await authorizeOwner(match[1], { projectId, allowedUid }, verify, (uid) =>
      readSignOutAt(c.env, uid),
    );
    if (result.kind === "unauthorized") return c.json({ error: "Unauthorized" }, 401);
    if (result.kind === "forbidden") return c.json({ error: "Forbidden" }, 403);
    if (result.kind === "unavailable") return c.json({ error: "Authentication unavailable" }, 503);
    c.set("authUser", result.user);
    await next();
  });
}
