import { useCallback } from "react";
import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { ownerDay } from "@repo/domain/habit-tracking";
import type { HistoryRange, HabitList } from "@repo/schemas/habit";
import type { VerifiedSession } from "@/features/auth/auth.types";
import {
  HabitRequestError,
  listHabitHistory,
  listHabits,
  mutateHabit,
} from "@/features/habits/habit-client";
import type { HabitMutation } from "@/features/habits/habit.types";

// A scheduled read waits past owner midnight so a timer firing a moment early
// still lands on the new date. Past the API's date it retries on a fixed
// interval, but only until this long after the boundary the device clock crossed.
const ROLLOVER_MARGIN_MS = 1_000;
const ROLLOVER_RETRY_MS = 60_000;
const ROLLOVER_DRIFT_MS = 5 * ROLLOVER_RETRY_MS;

/** True when the device clock has crossed into an owner date later than the API's. */
function datePassed(list: HabitList | undefined, now: number): boolean {
  return list !== undefined && ownerDay(now, list.timeZone).date > list.today;
}

/**
 * When the list next reads the owner date while progress is open. In step with
 * the API, that is the next owner midnight plus a margin. Past the API's date,
 * it is a retry interval inside the drift bound and nothing after it.
 */
function ownerDateRefreshIn(list: HabitList | undefined, now: number): number | false {
  if (!list) return false;
  const day = ownerDay(now, list.timeZone);
  if (day.date > list.today) {
    return now - day.start < ROLLOVER_DRIFT_MS ? ROLLOVER_RETRY_MS : false;
  }
  return day.end - now + ROLLOVER_MARGIN_MS;
}

/**
 * Whether a confirmed read left the schedule with nothing more to try: it was
 * taken once the device clock was already past the API's date by more than the
 * retries reach. Judged from when the read happened, so rendering needs no clock.
 */
function dateStalled(list: HabitList, readAt: number): boolean {
  const day = ownerDay(readAt, list.timeZone);
  return day.date > list.today && readAt - day.start >= ROLLOVER_DRIFT_MS;
}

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

/**
 * Read options for the habit list that keep the owner date current while
 * progress is open. The observer schedules a refetch at the next owner midnight
 * and, on opening or returning, one more whenever the device clock is past the
 * API's date, even inside the freshness window. The browser clock is only used
 * to time these reads; today itself is accepted from the API alone.
 */
export function habitRolloverQueryOptions(session: VerifiedSession) {
  return queryOptions({
    ...habitsQueryOptions(session),
    refetchInterval: (query) => ownerDateRefreshIn(query.state.data, Date.now()),
    refetchOnMount: (query) => (datePassed(query.state.data, Date.now()) ? "always" : false),
    refetchOnWindowFocus: (query) => (datePassed(query.state.data, Date.now()) ? "always" : false),
  });
}

/**
 * Keeps the owner date current while progress is open, and nothing else: no
 * request is scheduled once the observer unmounts with the collapsed section.
 * `stalled` reports that the confirmed read came too late for any scheduled
 * retry to follow, so the owner should confirm the date by hand. It is judged
 * at the read's own time, never at render time. A failed read keeps it hidden,
 * because the board then already offers its own retry.
 */
export function useHabitRollover(session: VerifiedSession) {
  const list = useQuery(habitRolloverQueryOptions(session));
  const data = list.data;
  return {
    stalled:
      data !== undefined &&
      dateStalled(data, list.dataUpdatedAt) &&
      !(list.isFetching || list.isError),
    retry: () => void list.refetch(),
  };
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

/**
 * Owns the lifetime read behind streaks and the heatmap, with its retry action.
 * A new owner date selects a new range; until that read is confirmed the
 * previous confirmed snapshot stays in view, so neither view blinks away and
 * the owner keeps the year and day being inspected.
 */
export function useHabitProgressHistory(session: VerifiedSession, id: string, range: HistoryRange) {
  const history = useQuery({
    ...habitHistoryQueryOptions(session, id, range),
    placeholderData: keepPreviousData,
  });
  return { ...history, retry: () => void history.refetch() };
}

/**
 * Invalidates only habits beneath the current observation after a write. A rejected
 * write leaves confirmed data alone, except for a conflict: its draft is reviewed
 * against refreshed values, so the list is read again before the owner retries.
 */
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
    onError: async (error) => {
      if (!session.signal.aborted && error instanceof HabitRequestError && error.status === 409) {
        await client.invalidateQueries({ queryKey: habitKeys(session) });
      }
    },
  });
}
