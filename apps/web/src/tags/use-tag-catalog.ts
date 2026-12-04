import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Tag } from "@repo/schemas/tag";
import type { usePlannerAuth } from "../auth/use-planner-auth";
import { changeTag, listTags } from "./tag-client";
import type { TagChange } from "./tag-client";

/** Owner session and cache prefix supplied by the planner auth hook. */
export type TagSession = Extract<
  ReturnType<typeof usePlannerAuth>["view"],
  { state: "authorized" }
>;

/** Owns tag queries and invalidation beneath the verified session's cache prefix. */
export function useTagCatalog(session: TagSession) {
  const client = useQueryClient();
  // The auth hook removes this prefix on sign-out or account replacement.
  const queryKey = [...session.key, "tags"];
  const list = useQuery({
    queryKey,
    queryFn: ({ signal }) => listTags(session, signal),
    retry: false,
  });
  const mutation = useMutation({
    gcTime: 0,
    mutationFn: (change: TagChange) => changeTag(session, change),
    onSuccess: async (_result, change) => {
      if (session.signal.aborted) return;
      if (change.method === "DELETE") {
        client.setQueryData<Tag[]>(queryKey, (tags) => tags?.filter((tag) => tag.id !== change.id));
      }
      await client.invalidateQueries({ queryKey });
    },
  });

  return { list, mutation };
}
