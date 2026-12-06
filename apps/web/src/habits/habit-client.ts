import {
  habitHistorySchema,
  habitListSchema,
  habitSummarySchema,
  savedHabitEntrySchema,
} from "@repo/schemas/habit";
import type { ChangeHabit, CreateHabit, HistoryRange, SaveHabitEntry } from "@repo/schemas/habit";
import type { usePlannerAuth } from "../auth/use-planner-auth";

export type HabitSession = Extract<
  ReturnType<typeof usePlannerAuth>["view"],
  { state: "authorized" }
>;

export type HabitMutation =
  | { action: "create"; habit: CreateHabit }
  | { action: "save"; id: string; date: string; entry: SaveHabitEntry }
  | { action: "clear"; id: string; date: string }
  | { action: "change"; id: string; change: ChangeHabit };

async function requestHabits(
  session: HabitSession,
  path: string,
  options: { method?: string; body?: object; signal?: AbortSignal } = {},
) {
  const signal = options.signal
    ? AbortSignal.any([session.signal, options.signal])
    : session.signal;
  signal.throwIfAborted();
  const token = await session.user.getIdToken();
  signal.throwIfAborted();
  const response = await fetch(`/api/habits${path}`, {
    method: options.method ?? "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    signal,
  });
  signal.throwIfAborted();
  if (response.status === 401 || response.status === 403) {
    throw new Error("Your session no longer has access. Sign out and sign in again.");
  }
  if (response.status >= 400 && response.status < 500) {
    const data: unknown = await response.json().catch(() => undefined);
    if (data && typeof data === "object" && "error" in data && typeof data.error === "string") {
      throw new Error(data.error);
    }
  }
  if (!response.ok) {
    throw new Error(
      options.method ? "Could not save the change. Try again." : "Could not load your habits.",
    );
  }
  return response;
}

export async function listHabits(session: HabitSession, signal: AbortSignal) {
  const response = await requestHabits(session, "", { signal });
  const list = habitListSchema.parse(await response.json());
  session.signal.throwIfAborted();
  signal.throwIfAborted();
  return list;
}

export async function listHabitHistory(
  session: HabitSession,
  id: string,
  range: HistoryRange,
  signal: AbortSignal,
) {
  const query = new URLSearchParams(range);
  const response = await requestHabits(session, `/${encodeURIComponent(id)}/entries?${query}`, {
    signal,
  });
  const history = habitHistorySchema.parse(await response.json());
  session.signal.throwIfAborted();
  signal.throwIfAborted();
  return history.entries;
}

export async function mutateHabit(session: HabitSession, mutation: HabitMutation) {
  if (mutation.action === "create") {
    const response = await requestHabits(session, "", { method: "POST", body: mutation.habit });
    const habit = habitSummarySchema.parse(await response.json());
    session.signal.throwIfAborted();
    return habit;
  }
  const habitPath = `/${encodeURIComponent(mutation.id)}`;
  if (mutation.action === "change") {
    const response = await requestHabits(session, habitPath, {
      method: "PATCH",
      body: mutation.change,
    });
    const habit = habitSummarySchema.parse(await response.json());
    session.signal.throwIfAborted();
    return habit;
  }
  const path = `${habitPath}/entries/${encodeURIComponent(mutation.date)}`;
  if (mutation.action === "clear") {
    await requestHabits(session, path, { method: "DELETE" });
    return;
  }
  const response = await requestHabits(session, path, { method: "PUT", body: mutation.entry });
  const entry = savedHabitEntrySchema.parse(await response.json());
  session.signal.throwIfAborted();
  return entry;
}
