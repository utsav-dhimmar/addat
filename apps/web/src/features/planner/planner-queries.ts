import { useState } from "react";
import { useQuery, useMutation, useQueryClient, queryOptions } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { ownerDay } from "@repo/domain/habit-tracking";
import { weekMonday } from "@repo/domain/iso-week";
import type { Plan, PlannerWrite } from "@repo/schemas/planner";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { RequestError } from "@/shared/http/request.types";
import { PRIVATE_READ_STALE_TIME } from "@/shared/query-client";
import { readWeek, sendChange } from "@/features/planner/planner-client";
import { isTagAssignmentError } from "@/features/tags/tag-assignment";
import { useRefreshTags } from "@/features/tags/tag-queries";

const prefix = (s: VerifiedSession) => [...s.key, "planner"] as const;
const key = (s: VerifiedSession, monday: string) => [...prefix(s), monday] as const;

/** A timer can request an updated date but cannot set the Today marker itself. */
export function rollover(plan: Pick<Plan, "today" | "timeZone"> | undefined, now: number) {
  if (!plan) return false;
  const day = ownerDay(now, plan.timeZone);
  if (day.date > plan.today) return now - day.start < 300000 ? 60000 : false;
  return day.end - now + 1000;
}

export const crossed = (data: Pick<Plan, "today" | "timeZone"> | undefined) =>
  data && ownerDay(Date.now(), data.timeZone).date > data.today ? ("always" as const) : true;

/** Keep fresh cache hits unless the owner date has changed while away. */
export function datedOptions(session: VerifiedSession, monday: string) {
  return queryOptions({
    queryKey: key(session, monday),
    queryFn: ({ signal }) => readWeek(session, signal, monday),
    staleTime: PRIVATE_READ_STALE_TIME,
    retry: false,
    refetchInterval: (q) => rollover(q.state.data, Date.now()),
    refetchOnWindowFocus: (q) => crossed(q.state.data),
    refetchOnMount: (q) => crossed(q.state.data),
  });
}

/** Only entry and Today use the undated endpoint. Pin the returned week thereafter. */
export function useWeek(session: VerifiedSession, initial?: string) {
  const client = useQueryClient();
  const [selected, setSelected] = useState(initial);
  const [visit, setVisit] = useState(0);
  function select(date?: string) {
    if (!date) setVisit((v) => v + 1);
    setSelected(date);
  }
  const current = useQuery<Plan>({
    queryKey: [...prefix(session), "current", visit],
    enabled: !selected,
    staleTime: PRIVATE_READ_STALE_TIME,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnMount: (q) => crossed(q.state.data),
    queryFn: async ({ signal }) => {
      const plan = await readWeek(session, signal);
      signal.throwIfAborted();
      session.signal.throwIfAborted();
      client.setQueryData(key(session, plan.monday), plan);
      return plan;
    },
  });
  if (!selected && current.isSuccess && !current.isFetching) select(current.data.monday);
  const pinned = useQuery({ ...datedOptions(session, selected ?? "pending"), enabled: !!selected });
  const query = selected ? pinned : current;
  return {
    selected,
    plan: selected ? pinned.data : undefined,
    error: query.isError,
    retry: () => query.refetch(),
    select,
  };
}

/** A move touches two weeks. Schedule changes affect management data in every week. */
export async function refreshWeeks(
  client: QueryClient,
  s: VerifiedSession,
  monday: string,
  w: PlannerWrite,
) {
  if (s.signal.aborted) return;
  if (w.kind === "schedule" || w.kind === "create")
    return client.invalidateQueries({ queryKey: prefix(s) });
  const dates = new Set([monday]);
  if (w.kind === "task") dates.add(weekMonday(w.value.date));
  await Promise.all([...dates].map((date) => client.invalidateQueries({ queryKey: key(s, date) })));
}

/** Refresh before settling a save or presenting a conflict. */
export function usePlannerSave(session: VerifiedSession, monday: string) {
  const client = useQueryClient();
  const refreshTags = useRefreshTags(session);
  return useMutation({
    mutationFn: (w: PlannerWrite) => sendChange(session, w),
    retry: false,
    gcTime: 0,
    // A rejected tag is reviewed against the refreshed catalog. The draft stays open
    // and nothing is sent again until the owner decides.
    onError: async (error) => {
      if (isTagAssignmentError(error)) await refreshTags();
    },
    onSettled: (_, error, w) => {
      if (!error || (error instanceof RequestError && [404, 409].includes(error.status)))
        return refreshWeeks(client, session, monday, w);
    },
  });
}
