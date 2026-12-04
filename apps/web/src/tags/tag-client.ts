import { tagListSchema } from "@repo/schemas/tag";
import type { CreateTag } from "@repo/schemas/tag";
import type { AuthUser } from "../auth/auth-client";

/** Credentials and lifetime of a single verified owner session. */
export type TagAccess = { user: AuthUser; signal: AbortSignal };

/** A catalog mutation described independently of UI and query state. */
export type TagChange =
  | { method: "POST"; value: CreateTag }
  | { method: "PATCH"; id: string; value: CreateTag }
  | { method: "DELETE"; id: string };

/** An HTTP failure the tag editor can map to field or operation feedback. */
export class TagRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function requestTags(access: TagAccess, change?: TagChange, querySignal?: AbortSignal) {
  const signal = querySignal ? AbortSignal.any([access.signal, querySignal]) : access.signal;
  signal.throwIfAborted();
  const token = await access.user.getIdToken();
  signal.throwIfAborted();
  const path =
    change && "id" in change ? `/api/tags/${encodeURIComponent(change.id)}` : "/api/tags";
  const response = await fetch(path, {
    method: change?.method ?? "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    ...(change && "value" in change ? { body: JSON.stringify(change.value) } : {}),
    signal,
  });
  signal.throwIfAborted();
  if (response.status === 409)
    throw new TagRequestError(409, "A tag with that name already exists.");
  if (response.status === 404)
    throw new TagRequestError(404, "That tag no longer exists. Reload your tags and try again.");
  if (response.status === 401 || response.status === 403)
    throw new TagRequestError(
      response.status,
      "Your session no longer has access. Sign out and sign in again.",
    );
  if (!response.ok)
    throw new TagRequestError(
      response.status,
      change ? "Could not save the change. Try again." : "Could not load your tags.",
    );
  return response;
}

/** Loads and validates the owner catalog. Either abort signal can cancel the read. */
export async function listTags(access: TagAccess, signal: AbortSignal) {
  const response = await requestTags(access, undefined, signal);
  const tags = tagListSchema.parse(await response.json());
  access.signal.throwIfAborted();
  signal.throwIfAborted();
  return tags;
}

/**
 * Submits a mutation while the owner session is active.
 * @throws {TagRequestError} If the API rejects the mutation.
 */
export async function changeTag(access: TagAccess, change: TagChange) {
  await requestTags(access, change);
}
