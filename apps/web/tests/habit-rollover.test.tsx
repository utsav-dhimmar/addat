import { focusManager, QueryClientProvider } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { nextCalendarDate, ownerDay } from "@repo/domain/habit-tracking";
import type { HabitList, HabitSummary } from "@repo/schemas/habit";
import { readSignOutAt } from "../../api/src/auth/owner-session-store";
import { createHabitRepository } from "../../api/src/habits/habit-repository";
import { createHabitRoutes } from "../../api/src/habits/habit-routes";
import { memoryFirestore } from "../../api/tests/memory-firestore";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { HabitBoard } from "@/features/habits/habit-board";
import { habitHistoryKey, habitTodayKey, useHabitRollover } from "@/features/habits/habit-queries";
import { stubFeatureFetch, testQueryClient } from "./test-utils";

const id = "550e8400-e29b-41d4-a716-446655440000";
const read: HabitSummary = {
  id,
  name: "Read",
  startDate: "2026-12-01",
  archivedDate: null,
  tagIds: [],
  tagRevision: 0,
  type: "boolean",
};
const session: VerifiedSession = {
  user: { uid: "owner", getIdToken: async () => "token" },
  session: { uid: "owner" },
  key: ["planner-session", "owner", 7],
  signal: new AbortController().signal,
  getIdToken: async () => "token",
};
const fetchApi = vi.fn<typeof fetch>();
let client: QueryClient;
/** The date the API answers with, and the zone it answers in. */
let answer: string;
let zone: string;

const listAt = (today: string): HabitList => ({
  today,
  timeZone: zone,
  habits: [read],
  todayEntries: [],
});

/** Puts the device clock at an instant and answers with the owner's date. */
function at(instant: string, ownerDate: string, ownerZone = "Asia/Kolkata") {
  vi.setSystemTime(Date.parse(instant));
  answer = ownerDate;
  zone = ownerZone;
}

/** Moves the clock and lets every timer and promise it triggers settle. */
async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

/**
 * Lets React receive the results. A result posted at the very tick the clock
 * stopped on needs one more tick to arrive.
 */
const settle = () => advance(1);

/**
 * Lets timers and the promises they trigger run until `ready`, then one more
 * tick for whatever reaching it schedules.
 */
async function until(ready: () => boolean) {
  for (let waited = 0; !ready() && waited < 10_000; waited += 1) await advance(1);
  if (!ready()) throw new Error("The view never reached the expected state");
  await settle();
}

/** Mounts hooks and views beneath one query client. */
function wrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

/** Mounts the schedule while progress is open, with the list not yet read. */
async function mountOpen() {
  const hook = renderHook(() => useHabitRollover(session), { wrapper: wrapper(client) });
  await advance(0);
  return hook;
}

/** Confirms the list for the owner's date on the device clock, as the board does before progress opens. */
function confirmList() {
  client.setQueryData(habitTodayKey(session), listAt(ownerDay(Date.now(), zone).date));
}

const listReads = () => fetchApi.mock.calls.length;
const confirmedDate = () => client.getQueryData<HabitList>(habitTodayKey(session))?.today;

beforeEach(() => {
  vi.useFakeTimers();
  fetchApi.mockImplementation(async () => Response.json(listAt(answer)));
  stubFeatureFetch(fetchApi);
  client = testQueryClient();
  // Half past five in the evening, Kolkata.
  at("2026-12-07T12:00:00Z", "2026-12-07");
});

afterEach(() => {
  cleanup();
  client.clear();
  focusManager.setFocused(undefined);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fetchApi.mockReset();
});

describe("owner day rollover while progress is open", () => {
  it("refreshes the owner date at owner midnight", async () => {
    await mountOpen();
    expect(listReads()).toBe(1);
    const midnight = ownerDay(Date.now(), zone).end;
    answer = "2026-12-08";
    // The read waits a moment past midnight so an early timer still lands on the new date.
    await advance(midnight - Date.now() + 999);
    expect(listReads()).toBe(1);
    await advance(2);
    expect(listReads()).toBe(2);
    expect(confirmedDate()).toBe("2026-12-08");
  });

  it("refreshes on return after a missed boundary, inside the freshness window", async () => {
    // Ten seconds to midnight, with yesterday's date confirmed.
    at("2026-12-07T18:29:50Z", "2026-12-07");
    const hook = await mountOpen();
    act(() => focusManager.setFocused(false));
    answer = "2026-12-08";
    // Midnight passes while the sheet is hidden; the scheduled read is skipped.
    await advance(20_000);
    expect(listReads()).toBe(1);
    // Back twenty seconds after the last read, well inside its sixty seconds of freshness.
    act(() => focusManager.setFocused(true));
    await advance(0);
    expect(listReads()).toBe(2);
    expect(confirmedDate()).toBe("2026-12-08");
    expect(hook.result.current.stalled).toBe(false);
  });

  it("refreshes when progress opens after a missed boundary", async () => {
    at("2026-12-07T18:29:50Z", "2026-12-07");
    confirmList();
    answer = "2026-12-08";
    vi.setSystemTime(Date.now() + 20_000);
    await mountOpen();
    expect(listReads()).toBe(1);
    expect(confirmedDate()).toBe("2026-12-08");
  });

  it("leaves a confirmed date alone when opening and returning", async () => {
    confirmList();
    const hook = await mountOpen();
    expect(listReads()).toBe(0);
    act(() => focusManager.setFocused(false));
    vi.setSystemTime(Date.now() + 30_000);
    act(() => focusManager.setFocused(true));
    await advance(0);
    expect(listReads()).toBe(0);
    expect(hook.result.current.stalled).toBe(false);
  });

  it("schedules by the owner's zone, not the device's", async () => {
    // Noon UTC is already the next date on Kiritimati, UTC+14.
    at("2026-12-07T12:00:00Z", "2026-12-08", "Pacific/Kiritimati");
    confirmList();
    await mountOpen();
    expect(listReads()).toBe(0);
    const ownersMidnight = ownerDay(Date.now(), zone).end;
    const clock = new Date();
    const devicesMidnight = new Date(
      clock.getFullYear(),
      clock.getMonth(),
      clock.getDate() + 1,
    ).getTime();
    answer = "2026-12-09";
    if (devicesMidnight !== ownersMidnight) {
      // The device's own midnight is not the owner's and changes nothing.
      await advance(devicesMidnight - Date.now() + 2_000);
      expect(listReads()).toBe(0);
    }
    await advance(ownersMidnight - Date.now() + 1_000);
    expect(listReads()).toBe(1);
    expect(confirmedDate()).toBe("2026-12-09");
  });

  it("follows the owner's daylight saving changes instead of a fixed day", async () => {
    // Noon in New York on the day clocks spring forward.
    at("2026-03-07T17:00:00Z", "2026-03-07", "America/New_York");
    await mountOpen();
    answer = "2026-03-08";
    // The shortened day ends at 05:00Z, not 24 hours after the previous midnight.
    await advance(Date.parse("2026-03-08T04:59:59Z") - Date.now());
    expect(listReads()).toBe(1);
    await advance(2_000);
    expect(listReads()).toBe(2);
    answer = "2026-03-09";
    // The next midnight is 23 hours after the shortened day began.
    await advance(Date.parse("2026-03-09T03:59:59Z") - Date.now());
    expect(listReads()).toBe(2);
    await advance(2_000);
    expect(listReads()).toBe(3);
    expect(confirmedDate()).toBe("2026-03-09");
  });

  it("keeps to the real length of the day clocks fall back", async () => {
    // Ten in the morning in New York on the 25-hour day.
    at("2026-11-01T15:00:00Z", "2026-11-01", "America/New_York");
    await mountOpen();
    answer = "2026-11-02";
    // Twenty-four hours after that morning would be an hour too early.
    await advance(Date.parse("2026-11-02T04:59:59Z") - Date.now());
    expect(listReads()).toBe(1);
    await advance(2_000);
    expect(listReads()).toBe(2);
    expect(confirmedDate()).toBe("2026-11-02");
  });

  it("retries a clock mismatch a bounded number of times, then offers a retry", async () => {
    // Ten seconds to midnight; the API keeps answering with the old date, as it
    // would for a device clock running more than five minutes ahead.
    at("2026-12-07T18:29:50Z", "2026-12-07");
    const hook = await mountOpen();
    // Reads land a second past midnight and then once a minute for five minutes.
    await advance(11_000);
    expect(listReads()).toBe(2);
    for (let retry = 1; retry <= 4; retry++) await advance(60_000);
    expect(listReads()).toBe(6);
    await settle();
    expect(hook.result.current.stalled).toBe(false);
    // The sixth read lands past the drift bound and is the last one.
    await advance(60_000);
    expect(listReads()).toBe(7);
    await settle();
    expect(hook.result.current.stalled).toBe(true);
    await advance(30 * 60_000);
    expect(listReads()).toBe(7);
    // The owner confirms the date by hand, and the schedule resumes from it.
    answer = "2026-12-08";
    await act(async () => hook.result.current.retry());
    expect(listReads()).toBe(8);
    await settle();
    expect(hook.result.current.stalled).toBe(false);
    expect(confirmedDate()).toBe("2026-12-08");
    await advance(10 * 60_000);
    expect(listReads()).toBe(8);
  });

  it("schedules nothing once progress closes", async () => {
    const hook = await mountOpen();
    hook.unmount();
    await advance(ownerDay(Date.now(), zone).end - Date.now() + 60_000);
    expect(listReads()).toBe(1);
  });
});

/** The real API handlers over in-memory Firestore for the test's owner, with the API's clock as given. */
function habitApi(clock: () => Date) {
  const { db } = memoryFirestore();
  const routes = createHabitRoutes(
    async () => ({ sub: "owner", auth_time: 0 }),
    async (_env, uid) => createHabitRepository(db, uid),
    clock,
    (_env, uid) => readSignOutAt(db, uid),
  );
  const env = {
    FIREBASE_PROJECT_ID: "demo-addat",
    ALLOWED_FIREBASE_UID: "owner",
    OWNER_TIME_ZONE: "Asia/Kolkata",
  };
  fetchApi.mockImplementation(async (input, init) =>
    routes.request(String(input).replace(/^\/api/, ""), init, env),
  );
  return createHabitRepository(db, "owner");
}

/** One streak count beneath its name. */
const figure = (label: string) => within(screen.getByRole("group", { name: label }));

/** The calendar cell of one owner date, or null before the heatmap shows its year. */
const cell = (date: string) =>
  screen.queryByRole("grid")?.querySelector<HTMLElement>(`[data-date="${date}"]`) ?? null;

/** Every write so far, as its method and path. */
const writes = () =>
  fetchApi.mock.calls
    .filter(([, init]) => init?.method !== "GET")
    .map(([input, init]) => `${init?.method} ${String(input)}`);

describe("the board across the owner day boundary", () => {
  it("closes the open day on return and keeps a draft on the date it was typed for", async () => {
    // Ten seconds to midnight on December 7 in Kolkata, for the device and the API alike.
    const before = Date.parse("2026-12-07T18:29:50Z");
    let clock = new Date(before);
    vi.setSystemTime(before);
    const repo = habitApi(() => clock);
    const habit = await repo.create(
      { name: "Walk", type: "quantity", target: 5000 },
      () => "2026-11-30",
    );
    for (let date = "2026-11-30"; date < "2026-12-07"; date = nextCalendarDate(date)) {
      await repo.save(habit.id, date, { value: 5000 }, () => date);
    }
    await repo.save(habit.id, "2026-12-07", { value: 0 }, () => "2026-12-07");
    render(<HabitBoard session={session} />, { wrapper: wrapper(client) });
    await until(() => screen.queryByRole("button", { name: "Streaks and heatmap" }) !== null);
    fireEvent.click(screen.getByRole("button", { name: "Streaks and heatmap" }));
    await until(() => cell("2026-12-07") !== null);
    // Yesterday's seven-day run stands while today is open and recorded incomplete.
    expect(figure("Current streak").getByText("7")).toBeInTheDocument();
    expect(figure("Longest streak").getByText("7")).toBeInTheDocument();
    expect(cell("2026-12-07")).toHaveAttribute("data-state", "incomplete");

    // A value is typed for December 7 and left unsaved.
    const row = within(screen.getByRole("region", { name: "Walk" }));
    fireEvent.change(row.getByLabelText("Value for Walk"), { target: { value: "6000" } });

    // The owner leaves. Midnight passes in both clocks while the sheet is hidden,
    // so the scheduled read is skipped.
    const reads = fetchApi.mock.calls.length;
    act(() => focusManager.setFocused(false));
    const midnight = ownerDay(Date.now(), "Asia/Kolkata").end;
    clock = new Date(midnight + 10_000);
    await advance(midnight + 10_000 - Date.now());
    expect(fetchApi.mock.calls.length).toBe(reads);

    // Back ten seconds after midnight: the list is reread inside its sixty seconds of freshness.
    act(() => focusManager.setFocused(true));
    await until(() => document.querySelector('time[datetime="2026-12-08"]') !== null);
    const december8 = habitHistoryKey(session, habit.id, { from: "2026-11-30", to: "2026-12-08" });
    await until(() => client.getQueryData(december8) !== undefined);
    // The open day closed incomplete, so yesterday's run is over and the new date is eligible.
    expect(figure("Current streak").getByText("0")).toBeInTheDocument();
    expect(figure("Longest streak").getByText("7")).toBeInTheDocument();
    expect(cell("2026-12-07")).toHaveAttribute("data-state", "incomplete");
    expect(cell("2026-12-08")).toHaveAttribute("data-state", "missing");
    expect(cell("2026-12-08")).toHaveAccessibleName(/2026: No entry$/);

    // The draft belonged to December 7: it is neither shown nor saved as December 8's value.
    expect(row.getByLabelText("Value for Walk")).toHaveValue(null);
    fireEvent.click(row.getByRole("button", { name: "Save" }));
    expect(row.getByLabelText("Value for Walk")).toHaveAccessibleDescription(
      "Enter a value of zero or more.",
    );
    expect(writes()).toEqual([]);
    fireEvent.change(row.getByLabelText("Value for Walk"), { target: { value: "5000" } });
    fireEvent.click(row.getByRole("button", { name: "Save" }));
    await until(() => cell("2026-12-08")?.getAttribute("data-state") === "complete");
    expect(writes()).toEqual([`PUT /api/habits/${habit.id}/entries/2026-12-08`]);
    expect(figure("Current streak").getByText("1")).toBeInTheDocument();
  });
});
