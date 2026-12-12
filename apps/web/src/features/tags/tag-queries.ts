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
        client.setQueryData<Tag[]>(tagKeys(session), (tags) =>
          tags?.filter((tag) => tag.id !== change.id),
        );
      }
      await client.invalidateQueries({ queryKey: tagKeys(session) });
    },
  });
  const retry = useCallback(() => void list.refetch(), [list]);
  return { list, mutation, retry };
}
