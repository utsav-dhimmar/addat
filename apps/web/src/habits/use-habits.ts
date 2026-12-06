import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { HistoryRange } from "@repo/schemas/habit";
import { listHabitHistory, listHabits, mutateHabit } from "./habit-client";
import type { HabitMutation, HabitSession } from "./habit-client";

export function useHabits(session: HabitSession) {
  return useQuery({
    queryKey: [...session.key, "habits", "today"],
    queryFn: ({ signal }) => listHabits(session, signal),
    retry: false,
  });
}

export function habitHistoryKey(session: HabitSession, id: string, range: HistoryRange) {
  return [...session.key, "habits", "history", id, range.from, range.to];
}

export function useHabitHistory(session: HabitSession, id: string, range: HistoryRange) {
  return useQuery({
    queryKey: habitHistoryKey(session, id, range),
    queryFn: ({ signal }) => listHabitHistory(session, id, range, signal),
    retry: false,
  });
}

export function useHabitMutation(session: HabitSession) {
  const client = useQueryClient();
  return useMutation({
    gcTime: 0,
    mutationFn: (change: HabitMutation) => mutateHabit(session, change),
    onSuccess: async () => {
      if (!session.signal.aborted) {
        await client.invalidateQueries({ queryKey: [...session.key, "habits"] });
      }
    },
  });
}
