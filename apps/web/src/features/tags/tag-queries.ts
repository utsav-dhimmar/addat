import { useCallback } from "react";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Tag } from "@repo/schemas/tag";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { changeTag, listTags } from "@/features/tags/tag-client";
import type { TagChange } from "@/features/tags/tag.types";

/** Tag queries live beneath the verified session's private cache prefix. */
export function tagKeys(session: VerifiedSession) {
  return [...session.key, "tags"] as const;
}

/** Public read options for the catalog; the transport adds the fresh token. */
export function tagListQueryOptions(session: VerifiedSession) {
  return queryOptions({
    queryKey: tagKeys(session),
    queryFn: ({ signal }) => listTags(session, signal),
    retry: false,
  });
}

/**
 * The session's catalog for assignment labels and pickers, sharing the Tags page's
 * read. `loaded` keeps a confirmed catalog available after a failed refresh, so
 * labels never fall back to showing nothing while a rename or deletion is pending.
 * With `enabled` false nothing is requested, though an already cached catalog is used.
 */
export function useTagList(session: VerifiedSession, enabled = true) {
  const list = useQuery({ ...tagListQueryOptions(session), enabled });
  return {
    tags: list.data ?? [],
    loaded: list.data !== undefined,
    pending: enabled && list.isPending,
    failed: list.isError,
    retry: () => void list.refetch(),
  };
}

/**
 * Refreshes the catalog after the API rejects a selection. Only tags beneath the
 * current observation are invalidated; nothing happens once its lifetime ends.
 */
export function useRefreshTags(session: VerifiedSession) {
  const client = useQueryClient();
  return useCallback(async () => {
    if (!session.signal.aborted) {
      await client.invalidateQueries({ queryKey: tagKeys(session) });
    }
  }, [client, session]);
}

/** Owns the catalog read, its retry action and confirmed-delete cache updates. */
export function useTagCatalog(session: VerifiedSession) {
  const client = useQueryClient();
  const list = useQuery(tagListQueryOptions(session));
  const mutation = useMutation({
    mutationKey: tagKeys(session),
    gcTime: 0,
    mutationFn: (change: TagChange) => changeTag(session, change),
    onSuccess: async (_result, change) => {
      if (session.signal.aborted) return;
      if (change.method === "DELETE") {
        await client.cancelQueries({ queryKey: tagKeys(session) });
        if (session.signal.aborted) return;
        client.setQueryData<Tag[]>(tagKeys(session), (tags) =>
          tags?.filter((tag) => tag.id !== change.id),
        );
        // Confirmed reads drop deleted tag references, so cached Planner reads must refresh.
        await Promise.all([
          client.invalidateQueries({ queryKey: [...session.key, "planner"] }),
          client.invalidateQueries({ queryKey: [...session.key, "milestones"] }),
        ]);
      }
      await client.invalidateQueries({ queryKey: tagKeys(session) });
    },
  });
  const retry = useCallback(() => void list.refetch(), [list]);
  return { list, mutation, retry };
}
