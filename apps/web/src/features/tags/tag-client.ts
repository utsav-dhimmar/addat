import { createTagSchema, tagListSchema, tagSchema } from "@repo/schemas/tag";
import type { Tag } from "@repo/schemas/tag";
import { apiPath, requestWithAccess } from "@/shared/http/request";
import {
  RequestAccessError,
  RequestError,
  type ApiPath,
  type RequestAccess,
} from "@/shared/http/request.types";

import type { TagChange } from "@/features/tags/tag.types";

/** An HTTP failure the tag editor can map to field or operation feedback. */
export class TagRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function mapFailure(error: unknown): never {
  if (error instanceof RequestAccessError) {
    throw new TagRequestError(
      error.status,
      "Your session no longer has access. Sign out and sign in again.",
    );
  }
  if (error instanceof RequestError) {
    if (error.status === 409) {
      throw new TagRequestError(409, "A tag with that name already exists.");
    }
    if (error.status === 404) {
      throw new TagRequestError(404, "That tag no longer exists. Reload your tags and try again.");
    }
    throw new TagRequestError(error.status, error.message);
  }
  throw error;
}

/** Loads and validates the owner catalog. Either abort signal can cancel the read. */
export async function listTags(access: RequestAccess, signal: AbortSignal): Promise<Tag[]> {
  try {
    const tags = await requestWithAccess(access, "/api/tags", {
      signal,
      parse: (body) => tagListSchema.parse(body),
    });
    access.signal.throwIfAborted();
    signal.throwIfAborted();
    return tags;
  } catch (error) {
    return mapFailure(error);
  }
}

/**
 * Validates and submits a mutation while the owner session is active.
 * Create and update responses are validated; deletes are intentionally empty.
 * @throws {TagRequestError} If the API rejects the mutation.
 */
export async function changeTag(
  access: RequestAccess,
  change: TagChange,
): Promise<Tag | undefined> {
  if (change.method === "DELETE") {
    try {
      await requestWithAccess(access, apiPath(`/api/tags/${encodeURIComponent(change.id)}`), {
        method: "DELETE",
        empty: true,
      });
      access.signal.throwIfAborted();
      return undefined;
    } catch (error) {
      return mapFailure(error);
    }
  }
  const value = createTagSchema.parse(change.value);
  const path: ApiPath =
    change.method === "PATCH" ? apiPath(`/api/tags/${encodeURIComponent(change.id)}`) : "/api/tags";
  try {
    const tag = await requestWithAccess(access, path, {
      method: change.method,
      body: value,
      parse: (body) => tagSchema.parse(body),
    });
    access.signal.throwIfAborted();
    return tag;
  } catch (error) {
    return mapFailure(error);
  }
}
