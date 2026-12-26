import {
  changeHabitSchema,
  createHabitSchema,
  habitDateSchema,
  habitHistorySchema,
  habitListSchema,
  habitSummarySchema,
  saveHabitEntrySchema,
  savedHabitEntrySchema,
} from "@repo/schemas/habit";
import type { HistoryRange } from "@repo/schemas/habit";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { apiPath, requestWithAccess } from "@/shared/http/request";
import { RequestAccessError, RequestError } from "@/shared/http/request.types";

import type { HabitMutation } from "@/features/habits/habit.types";

/**
 * An HTTP failure the habit views map to feedback. The status tells a stale tag
 * revision (409) from a rejected value (400), and `field` names an unavailable tag.
 */
export class HabitRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

function mapFailure(error: unknown): never {
  if (error instanceof RequestAccessError) {
    throw new HabitRequestError(
      error.status,
      "Your session no longer has access. Sign out and sign in again.",
    );
  }
  if (error instanceof RequestError) {
    throw new HabitRequestError(error.status, error.message, error.field);
  }
  throw error;
}

/** Lists today's habits and entries through the shared transport. */
export async function listHabits(session: VerifiedSession, signal: AbortSignal) {
  try {
    const list = await requestWithAccess(session, "/api/habits", {
      signal,
      parse: (body) => habitListSchema.parse(body),
    });
    session.signal.throwIfAborted();
    signal.throwIfAborted();
    return list;
  } catch (error) {
    return mapFailure(error);
  }
}

/** Lists one habit's entries over an inclusive date range. */
export async function listHabitHistory(
  session: VerifiedSession,
  id: string,
  range: HistoryRange,
  signal: AbortSignal,
) {
  const query = new URLSearchParams(range);
  try {
    const history = await requestWithAccess(
      session,
      apiPath(`/api/habits/${encodeURIComponent(id)}/entries?${query}`),
      { signal, parse: (body) => habitHistorySchema.parse(body) },
    );
    session.signal.throwIfAborted();
    signal.throwIfAborted();
    return history.entries;
  } catch (error) {
    return mapFailure(error);
  }
}

/** Applies a shared operation schema at submission and validates the response. */
export async function mutateHabit(session: VerifiedSession, mutation: HabitMutation) {
  try {
    if (mutation.action === "create") {
      const habit = await requestWithAccess(session, "/api/habits", {
        method: "POST",
        body: createHabitSchema.parse(mutation.habit),
        parse: (body) => habitSummarySchema.parse(body),
      });
      session.signal.throwIfAborted();
      return habit;
    }
    const habitPath = apiPath(`/api/habits/${encodeURIComponent(mutation.id)}`);
    if (mutation.action === "change") {
      const habit = await requestWithAccess(session, habitPath, {
        method: "PATCH",
        body: changeHabitSchema.parse(mutation.change),
        parse: (body) => habitSummarySchema.parse(body),
      });
      session.signal.throwIfAborted();
      return habit;
    }
    const date = habitDateSchema.parse(mutation.date);
    const path = apiPath(`${habitPath}/entries/${encodeURIComponent(date)}`);
    if (mutation.action === "clear") {
      await requestWithAccess(session, path, { method: "DELETE", empty: true });
      session.signal.throwIfAborted();
      return;
    }
    const entry = await requestWithAccess(session, path, {
      method: "PUT",
      body: saveHabitEntrySchema.parse(mutation.entry),
      parse: (body) => savedHabitEntrySchema.parse(body),
    });
    session.signal.throwIfAborted();
    return entry;
  } catch (error) {
    return mapFailure(error);
  }
}
