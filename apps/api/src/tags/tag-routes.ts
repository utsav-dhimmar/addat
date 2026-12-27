import { OpenAPIHono } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import type { TokenVerifier } from "../auth/owner-service";
import type { ReadSignOutAt } from "../auth/owner-session-store";
import { requireOwner } from "../auth/require-owner";
import type { WorkerEnv } from "../worker-env";
import { connectFirestore } from "../firestore";
import {
  createTagOperation,
  deleteTagOperation,
  listTagsOperation,
  updateTagOperation,
} from "./tag-operations";
import { createTagRepository, TagRepositoryError } from "./tag-repository";
import type { TagRepository } from "./tag-repository.types";

type OpenTagRepository = (env: WorkerEnv["Bindings"], uid: string) => Promise<TagRepository>;

const openRepository: OpenTagRepository = async (env, uid) => {
  return createTagRepository(await connectFirestore(env), uid);
};

/**
 * Registers the documented tag operations behind the owner guard.
 * The repository opener receives the verified UID and runs after request validation.
 * Expected catalog failures become 404 or 409, and storage failures become 503.
 */
export function createTagRoutes(
  verify?: TokenVerifier,
  openCatalog: OpenTagRepository = openRepository,
  readSignOutAt?: ReadSignOutAt,
) {
  const routes = new OpenAPIHono<WorkerEnv>({
    defaultHook: (result, c) => {
      if (!result.success) return c.json({ error: "Invalid tag input" }, 400);
    },
  });
  routes.use(
    "/tags/*",
    async (c, next) => {
      c.header("Cache-Control", "no-store");
      await next();
    },
    requireOwner(verify, readSignOutAt),
  );
  routes.onError((error, c) => {
    if (error instanceof HTTPException && error.status === 400) {
      return c.json({ error: "Invalid tag input" }, 400);
    }
    if (error instanceof TagRepositoryError) {
      return error.kind === "duplicate"
        ? c.json({ error: "Tag name already exists" }, 409)
        : c.json({ error: "Tag not found" }, 404);
    }
    return c.json({ error: "Tag storage unavailable" }, 503);
  });

  return routes
    .openapi(listTagsOperation, async (c) => {
      const repo = await openCatalog(c.env, c.get("authUser").uid);
      return c.json(await repo.list(), 200);
    })
    .openapi(createTagOperation, async (c) => {
      const repo = await openCatalog(c.env, c.get("authUser").uid);
      return c.json(await repo.create(c.req.valid("json")), 201);
    })
    .openapi(updateTagOperation, async (c) => {
      const repo = await openCatalog(c.env, c.get("authUser").uid);
      return c.json(await repo.update(c.req.valid("param").tagId, c.req.valid("json")), 200);
    })
    .openapi(deleteTagOperation, async (c) => {
      const repo = await openCatalog(c.env, c.get("authUser").uid);
      await repo.remove(c.req.valid("param").tagId);
      return c.body(null, 204);
    });
}

export const tagRoutes = createTagRoutes();
