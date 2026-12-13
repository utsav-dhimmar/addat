import { useCallback } from "react";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { HistoryRange } from "@repo/schemas/habit";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { listHabitHistory, listHabits, mutateHabit } from "@/features/habits/habit-client";
import type { HabitMutation } from "@/features/habits/habit.types";

/** Habit cache keys are always scoped to one verified observation. */
export function habitKeys(session: VerifiedSession) {
  return [...session.key, "habits"] as const;
}

/** Keeps the owner-date list separate from all history ranges. */
export function habitTodayKey(session: VerifiedSession) {
  return [...habitKeys(session), "today"] as const;
}

/** Cache key for one habit and inclusive range; other ranges stay separate. */
export function habitHistoryKey(session: VerifiedSession, id: string, range: HistoryRange) {
  return [...habitKeys(session), "history", id, range.from, range.to] as const;
}

/** Read options for today's habits and entries. */
export function habitsQueryOptions(session: VerifiedSession) {
  return queryOptions({
    queryKey: habitTodayKey(session),
    queryFn: ({ signal }) => listHabits(session, signal),
    retry: false,
  });
}

/** Read options for one habit and inclusive range; other ranges stay isolated. */
export function habitHistoryQueryOptions(
  session: VerifiedSession,
  id: string,
  range: HistoryRange,
) {
  return queryOptions({
    queryKey: habitHistoryKey(session, id, range),
    queryFn: ({ signal }) => listHabitHistory(session, id, range, signal),
    retry: false,
  });
}

/** Owns the today read, its retry action. */
export function useHabits(session: VerifiedSession) {
  const list = useQuery(habitsQueryOptions(session));
  return { ...list, retry: () => void list.refetch() };
}

/** Refreshes one loaded range without invalidating another habit or range. */
export function useRefreshHabitHistory(session: VerifiedSession) {
  const client = useQueryClient();
  return useCallback(
    async (id: string, range: HistoryRange) => {
      if (!session.signal.aborted) {
        await client.invalidateQueries({ queryKey: habitHistoryKey(session, id, range) });
      }
    },
    [client, session],
  );
}

/**
 * Owns one range's history read and its retry action. A same-range refresh is
 * available without mounting another query observer for the range.
 */
export function useHabitHistory(session: VerifiedSession, id: string, range: HistoryRange) {
  const history = useQuery(habitHistoryQueryOptions(session, id, range));
  const refreshHistory = useRefreshHabitHistory(session);
  const refresh = useCallback(async () => refreshHistory(id, range), [refreshHistory, id, range]);
  return { ...history, retry: () => void history.refetch(), refresh };
}

/** Invalidates only habits beneath the current observation after a write. */
export function useHabitMutation(session: VerifiedSession) {
  const client = useQueryClient();
  return useMutation({
    mutationKey: habitKeys(session),
    gcTime: 0,
    mutationFn: (change: HabitMutation) => mutateHabit(session, change),
    onSuccess: async () => {
      if (!session.signal.aborted) {
        await client.invalidateQueries({ queryKey: habitKeys(session) });
      }
    },
  });
}
