import { useState } from "react";
import { queryOptions, useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { milestoneSchema } from "@repo/schemas/milestone";
import type { MilestoneYear } from "@repo/schemas/milestone";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { RequestError } from "@/shared/http/request.types";
import { PRIVATE_READ_STALE_TIME } from "@/shared/query-client";
import { crossed, rollover } from "@/features/planner/planner-queries";
import { readYear, writeMilestone } from "@/features/planner/milestone-client";
import type { MilestoneWrite } from "@/features/planner/milestone-client";
import { isTagAssignmentError } from "@/features/tags/tag-assignment";
import { useRefreshTags } from "@/features/tags/tag-queries";

const key = (session: VerifiedSession, year: string) =>
  [...session.key, "milestones", year] as const;

export function yearOptions(session: VerifiedSession, year: string) {
  return queryOptions({
    queryKey: key(session, year),
    queryFn: ({ signal }) => readYear(session, signal, year),
    staleTime: PRIVATE_READ_STALE_TIME,
    retry: false,
    refetchInterval: (q) => rollover(q.state.data, Date.now()),
    refetchOnWindowFocus: (q) => crossed(q.state.data),
    refetchOnMount: (q) => crossed(q.state.data),
  });
}

/** Discover the current year only on entry and This year. Keep the returned year pinned across midnight. */
export function useYear(session: VerifiedSession, initial?: string) {
  const client = useQueryClient();
  const [selected, setSelected] = useState(initial);
  const [visit, setVisit] = useState(0);
  function select(year?: string) {
    if (!year) setVisit((v) => v + 1);
    setSelected(year);
  }
  const current = useQuery<MilestoneYear>({
    queryKey: [...key(session, "current"), visit],
    enabled: !selected,
    staleTime: PRIVATE_READ_STALE_TIME,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnMount: (q) => crossed(q.state.data),
    queryFn: async ({ signal }) => {
      const result = await readYear(session, signal);
      signal.throwIfAborted();
      session.signal.throwIfAborted();
      client.setQueryData(key(session, result.year), result);
      return result;
    },
  });
  if (!selected && current.isSuccess && !current.isFetching) select(current.data.year);
  const pinned = useQuery({ ...yearOptions(session, selected ?? "pending"), enabled: !!selected });
  const query = selected ? pinned : current;
  return {
    selected,
    select,
    plan: selected ? pinned.data : undefined,
    error: query.isError,
    retry: query.refetch,
  };
}

export function isConflict(error: unknown) {
  return error instanceof RequestError && (error.status === 404 || error.status === 409);
}

/** Keep the confirmed result visible even if refreshing the year subsequently fails. */
export function useMilestoneSave(session: VerifiedSession, source: string) {
  const client = useQueryClient();
  const refreshTags = useRefreshTags(session);
  return useMutation({
    mutationFn: (change: MilestoneWrite) => writeMilestone(session, change),
    retry: false,
    gcTime: 0,
    // A rejected tag is reviewed against the refreshed catalog. The draft stays open.
    onError: async (error) => {
      if (isTagAssignmentError(error)) await refreshTags();
    },
    onSettled: async (saved, error, change) => {
      if (session.signal.aborted || (error && !isConflict(error))) return;
      // Read before either year is updated: a move removes the item from the year it left.
      const confirmed =
        "value" in change
          ? client
              .getQueryData<MilestoneYear>(key(session, source))
              ?.milestones.find((item) => item.id === change.id)
          : undefined;
      const years = new Set([source]);
      if ("value" in change) years.add(change.value.year);
      await Promise.all(
        [...years].map(async (year) => {
          const queryKey = key(session, year);
          await client.cancelQueries({ queryKey });
          if (session.signal.aborted) return;
          if (!error) {
            client.setQueryData<MilestoneYear>(queryKey, (old) => {
              if (!old) return;
              const milestones = old.milestones.filter((item) => item.id !== change.id);
              if (saved?.year === year) {
                // The response carries only a revision. A field the request left out,
                // such as the tags of a toggle or a move, keeps its confirmed value.
                milestones.push(milestoneSchema.parse({ tagIds: [], ...confirmed, ...saved }));
              }
              return { ...old, milestones };
            });
          }
          await client.invalidateQueries({ queryKey });
        }),
      );
    },
  });
}
