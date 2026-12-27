import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { RouterProvider } from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";
import { readSignOutAt } from "../../api/src/auth/owner-session-store";
import { createHabitRepository } from "../../api/src/habits/habit-repository";
import { createHabitRoutes } from "../../api/src/habits/habit-routes";
import { createTagRepository } from "../../api/src/tags/tag-repository";
import { createTagRoutes } from "../../api/src/tags/tag-routes";
import { memoryFirestore } from "../../api/tests/memory-firestore";
import type { SavedHabitEntry } from "@repo/schemas/habit";
import { nextCalendarDate } from "@repo/domain/habit-tracking";
import { AuthAccessError, verifySession } from "@/features/auth/session-query";
import { allowOwner, authObserver, owner } from "./auth-harness";
import {
  chooseOption,
  createTestRouter,
  renderWithQuery,
  searchHabit,
  searchOption,
  stubFeatureFetch,
  testQueryClient,
} from "./test-utils";

vi.mock("@/features/auth/auth-client", async (original) => ({
  ...(await original<typeof import("@/features/auth/auth-client")>()),
  observeAuth: vi.fn(),
  signOutOfGoogle: vi.fn(),
}));

vi.mock("@/features/auth/sign-out", () => ({ recordSignOut: vi.fn() }));

vi.mock("@/features/auth/session-query", async (original) => ({
  ...(await original<typeof import("@/features/auth/session-query")>()),
  verifySession: vi.fn(),
}));

const id = "550e8400-e29b-41d4-a716-446655440000";
const today = "2026-12-07";
const walk = {
  id,
  name: "Walk",
  startDate: today,
  archivedDate: null,
  tagIds: [],
  tagRevision: 0,
  type: "quantity",
  target: 5000,
  pendingTarget: null,
};
const list = { today, timeZone: "Asia/Kolkata", habits: [walk], todayEntries: [] };
let auth: ReturnType<typeof authObserver>;
const fetchHabits = vi.fn<typeof fetch>();
let catalog: Mock<typeof fetch>;
/** The web session's token is a stand-in, so every request is the allowlisted owner. */
const asOwner = async () => ({ sub: owner.uid, auth_time: 0 });
/** The tag picker in History settings, which belongs to the selected habit. */
const settingsPicker = () =>
  within(
    within(screen.getByRole("region", { name: "Habit history" })).getByRole("group", {
      name: "Tags",
    }),
  );
/** Every habit change sent so far, as its request body. */
const patches = () =>
  fetchHabits.mock.calls
    .filter(([, init]) => init?.method === "PATCH")
    .map(([, init]) => JSON.parse(String(init?.body)));
/** How many entry saves have been sent. */
const entryWrites = () =>
  fetchHabits.mock.calls.filter(([, init]) => init?.method === "PUT").length;

beforeEach(() => {
  auth = authObserver();
  allowOwner();
  catalog = stubFeatureFetch(fetchHabits);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

async function openHabits() {
  const router = createTestRouter("/habits");
  const client = testQueryClient();
  await router.load();
  const rendered = renderWithQuery(<RouterProvider router={router} />, client);
  await screen.findByText(/checking your session/i);
  return { client, ...rendered };
}

/** The real habit and tag handlers over in-memory Firestore, with the API clock at 01:30 on December 7 unless given. */
function memoryApi(now: () => Date = () => new Date("2026-12-06T20:00:00Z")) {
  const { db, data } = memoryFirestore();
  const verify = asOwner;
  const readSession = (_env: unknown, uid: string) => readSignOutAt(db, uid);
  const env = {
    FIREBASE_PROJECT_ID: "demo-addat",
    ALLOWED_FIREBASE_UID: owner.uid,
    OWNER_TIME_ZONE: "Asia/Kolkata",
  };
  const habits = createHabitRoutes(
    verify,
    async (_env, uid) => createHabitRepository(db, uid),
    now,
    readSession,
  );
  const tags = createTagRoutes(
    verify,
    async (_env, uid) => createTagRepository(db, uid),
    readSession,
  );
  const handle = async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace(/^\/api/, "");
    const routes = path.startsWith("/tags") ? tags : habits;
    return routes.request(path, init, env);
  };
  fetchHabits.mockImplementation(handle);
  catalog.mockImplementation(handle);
  return {
    repo: createHabitRepository(db, owner.uid),
    tags: createTagRepository(db, owner.uid),
    data,
  };
}

/** Loads the range from `from` through today in the correction editor and returns its value input. */
async function loadWalkHistory(from = today) {
  const history = within(await screen.findByRole("region", { name: "Habit history" }));
  if (from !== today) fireEvent.change(history.getByLabelText("From"), { target: { value: from } });
  fireEvent.click(history.getByRole("button", { name: "Load history" }));
  return history.findByLabelText("Value for Walk");
}

/** Expands Streaks and heatmap for the selected habit and waits for its calendar. */
async function openProgress() {
  const history = within(await screen.findByRole("region", { name: "Habit history" }));
  fireEvent.click(history.getByRole("button", { name: "Streaks and heatmap" }));
  return screen.findByRole("grid");
}

/** History as the board shows it. */
const historyRegion = () => within(screen.getByRole("region", { name: "Habit history" }));

/** The correction editor for one date of the loaded range. */
const editor = (region: ReturnType<typeof within>, date: string) =>
  within(region.getByRole("group", { name: `Entry for ${date}` }));

/** One streak count beneath its name. */
const figure = (label: string) => within(screen.getByRole("group", { name: label }));

/** The heatmap cell of one owner date. Its spoken name carries everything a user can inspect. */
function cell(date: string) {
  const node = screen.getByRole("grid").querySelector<HTMLElement>(`[data-date="${date}"]`);
  if (!node) throw new Error(`No cell for ${date}`);
  return node;
}

/** Every read of saved entries so far, from the editor and from progress alike. */
const entryReads = () =>
  fetchHabits.mock.calls.filter(([input]) => String(input).includes("/entries?"));

describe("Habits view", () => {
  it("drops a history correction when access expires", async () => {
    fetchHabits
      .mockResolvedValueOnce(Response.json(list))
      .mockResolvedValueOnce(Response.json({ entries: [] }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json(list))
      .mockResolvedValueOnce(Response.json({ entries: [] }));
    await openHabits();
    act(() => auth.emit(owner));

    fireEvent.change(await loadWalkHistory(), { target: { value: "43" } });
    fireEvent.click(
      within(screen.getByRole("region", { name: "Habit history" })).getByRole("button", {
        name: "Save",
      }),
    );
    await screen.findByText(/session expired/i);
    expect(screen.queryByRole("region", { name: "Habit history" })).toBeNull();
    act(() => auth.emit(owner));
    expect(await loadWalkHistory()).toHaveValue(null);
  });
  it("creates, logs, and reloads both habit types through the API and repository", async () => {
    const { data } = memoryApi();
    const page = await openHabits();
    act(() => auth.emit(owner));
    const name = await screen.findByLabelText("Name");
    fireEvent.change(name, { target: { value: "Read" } });
    fireEvent.click(screen.getByRole("button", { name: "Add habit" }));
    const read = within(await screen.findByRole("region", { name: "Read" }));
    await waitFor(() => expect(name).toHaveValue(""));
    fireEvent.change(name, { target: { value: "Walk 5,000 steps" } });
    await chooseOption(screen.getByLabelText("Type"), "Quantity");
    fireEvent.change(screen.getByLabelText("Daily target"), { target: { value: "5000" } });
    fireEvent.click(screen.getByRole("button", { name: "Add habit" }));
    const walkRow = within(await screen.findByRole("region", { name: "Walk 5,000 steps" }));

    await chooseOption(read.getByLabelText("Status for Read"), "Done");
    fireEvent.click(read.getByRole("button", { name: "Save" }));
    await read.findByText("Complete");
    fireEvent.change(walkRow.getByLabelText("Value for Walk 5,000 steps"), {
      target: { value: "5000" },
    });
    fireEvent.click(walkRow.getByRole("button", { name: "Save" }));
    await walkRow.findByText("Complete");
    const saveWalk = walkRow.getByRole("button", { name: "Save" });
    await waitFor(() => expect(saveWalk).toBeEnabled());
    fireEvent.click(saveWalk);
    await waitFor(() =>
      expect(
        fetchHabits.mock.calls.filter(([, init]) => init?.body === '{"value":5000}'),
      ).toHaveLength(2),
    );
    await waitFor(() => expect(saveWalk).toBeEnabled());
    expect([...data.keys()].filter((key) => key.endsWith(`/entries/${today}`))).toHaveLength(2);

    page.unmount();
    await openHabits();
    act(() => auth.emit(owner));
    const readAfterReload = within(await screen.findByRole("region", { name: "Read" }));
    const walkAfterReload = within(await screen.findByRole("region", { name: "Walk 5,000 steps" }));
    expect(readAfterReload.getByLabelText("Status for Read")).toHaveTextContent(/^Done$/);
    expect(walkAfterReload.getByLabelText("Value for Walk 5,000 steps")).toHaveValue(5000);
    expect(readAfterReload.getByText("Complete")).toBeInTheDocument();
    expect(walkAfterReload.getByText("Complete")).toBeInTheDocument();
  });

  it("schedules a target, archives, and corrects and clears a historical zero", async () => {
    const { repo } = memoryApi();
    const prior = "2026-12-06";
    const habit = await repo.create({ name: "Walk", type: "quantity", target: 5000 }, () => prior);
    await repo.save(habit.id, prior, { value: 4500 }, () => prior);
    const page = await openHabits();
    act(() => auth.emit(owner));
    const history = within(await screen.findByRole("region", { name: "Habit history" }));
    fireEvent.change(history.getByLabelText("New target"), { target: { value: "4000" } });
    fireEvent.click(history.getByRole("button", { name: "Change target" }));
    expect(await history.findByText(/Target 4,000 starts/)).toHaveTextContent("2026-12-08");
    const archive = history.getByRole("button", { name: "Archive habit" });
    await waitFor(() => expect(archive).toBeEnabled());
    fireEvent.click(archive);
    await waitFor(() =>
      expect(history.getByLabelText("Habit")).toHaveTextContent("Walk (archived)"),
    );
    expect(screen.queryByRole("region", { name: "Walk" })).not.toBeInTheDocument();
    fireEvent.change(history.getByLabelText("From"), { target: { value: prior } });
    fireEvent.click(history.getByRole("button", { name: "Load history" }));
    fireEvent.click(await history.findByRole("button", { name: /4,500.*5,000/ }));
    const edit = within(history.getByRole("group", { name: `Entry for ${prior}` }));
    const value = edit.getByLabelText("Value for Walk");
    fireEvent.change(value, { target: { value: "0" } });
    fireEvent.click(edit.getByRole("button", { name: "Save" }));
    expect(await edit.findByText("0 / 5,000 · Incomplete")).toBeInTheDocument();
    const clear = edit.getByRole("button", { name: "Clear entry" });
    await waitFor(() => expect(clear).toBeEnabled());
    fireEvent.click(clear);
    expect(await edit.findByText("No entry")).toBeInTheDocument();
    await waitFor(() => expect(edit.getByLabelText("Value for Walk")).toHaveValue(null));

    page.unmount();
    await openHabits();
    act(() => auth.emit(owner));
    const reopened = within(await screen.findByRole("region", { name: "Habit history" }));
    expect(reopened.getByLabelText("Habit")).toHaveTextContent("Walk (archived)");
    fireEvent.change(reopened.getByLabelText("From"), { target: { value: prior } });
    fireEvent.click(reopened.getByRole("button", { name: "Load history" }));
    expect(await reopened.findByText("No entries in this range.")).toBeInTheDocument();
  });

  it("isolates history requests and drafts when the selected habit or range changes", async () => {
    const prior = "2026-12-06";
    const secondId = "550e8400-e29b-41d4-a716-446655440001";
    const initial = {
      ...list,
      habits: [
        { ...walk, startDate: prior },
        { ...walk, id: secondId, name: "Run", startDate: prior },
      ],
    };
    fetchHabits.mockResolvedValueOnce(Response.json(initial));
    let respond: ((response: Response) => void) | undefined;
    fetchHabits.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        respond = resolve;
      }),
    );
    fetchHabits.mockImplementation(async () => Response.json({ entries: [] }));
    await openHabits();
    act(() => auth.emit(owner));
    const history = within(await screen.findByRole("region", { name: "Habit history" }));
    fireEvent.click(history.getByRole("button", { name: "Load history" }));
    await waitFor(() => expect(fetchHabits).toHaveBeenCalledTimes(2));
    fireEvent.change(history.getByLabelText("From"), { target: { value: prior } });
    expect(fetchHabits.mock.calls[1]?.[1]?.signal?.aborted).toBe(true);
    fireEvent.click(history.getByRole("button", { name: "Load history" }));
    const walkValue = await history.findByLabelText("Value for Walk");
    fireEvent.change(walkValue, { target: { value: "21" } });
    await searchHabit(history.getByLabelText("Habit"), "Run");
    fireEvent.click(history.getByRole("button", { name: "Load history" }));
    expect(await history.findByLabelText("Value for Run")).toHaveValue(null);
    await act(async () =>
      respond?.(
        Response.json({
          entries: [
            {
              habitId: id,
              date: today,
              type: "quantity",
              value: 55,
              target: 5000,
              complete: false,
            },
          ],
        }),
      ),
    );
    expect(history.queryByText(/55 \/ 5,000/)).not.toBeInTheDocument();
    expect(history.queryByLabelText("Value for Walk")).not.toBeInTheDocument();
  });

  it("checks the signed-out and denied states before requesting habit data", async () => {
    await openHabits();
    act(() => auth.emit(null));
    expect(await screen.findByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
    vi.mocked(verifySession).mockRejectedValueOnce(new AuthAccessError(403));
    act(() => auth.emit({ ...owner, uid: "other" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("does not have access");
    expect(fetchHabits).not.toHaveBeenCalled();
  });

  it("discards late responses after account replacement", async () => {
    let respond: ((response: Response) => void) | undefined;
    const pending = new Promise<Response>((resolve) => {
      respond = resolve;
    });
    fetchHabits.mockReturnValueOnce(pending);
    const { client } = await openHabits();
    act(() => auth.emit(owner));
    await waitFor(() => expect(fetchHabits).toHaveBeenCalledOnce());
    vi.mocked(verifySession).mockRejectedValueOnce(new AuthAccessError(403));
    act(() => auth.emit({ ...owner, uid: "other" }));
    await screen.findByRole("alert");
    await act(async () => respond?.(Response.json(list)));
    expect(fetchHabits.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(client.getQueriesData({ queryKey: ["planner-session", "owner"] })).toEqual([]);
    expect(screen.queryByRole("heading", { name: "Walk" })).not.toBeInTheDocument();
  });

  it("uses the API date, keeps a failed draft, and removes cached habits on sign-out", async () => {
    const saved = {
      habitId: id,
      date: today,
      type: "quantity",
      value: 5000,
      target: 5000,
      complete: true,
    };
    fetchHabits.mockResolvedValueOnce(Response.json(list));
    const { client } = await openHabits();
    act(() => auth.emit(owner));
    expect(await screen.findByText("Asia/Kolkata")).toBeInTheDocument();
    const row = within(screen.getByRole("region", { name: "Walk" }));
    const value = row.getByLabelText("Value for Walk");
    fireEvent.click(row.getByRole("button", { name: "Save" }));
    expect(value).toHaveAccessibleDescription("Enter a value of zero or more.");
    fireEvent.change(value, { target: { value: "5000" } });
    fetchHabits.mockResolvedValueOnce(new Response(null, { status: 503 }));
    fireEvent.click(row.getByRole("button", { name: "Save" }));
    expect(await row.findByRole("alert")).toHaveTextContent("Could not save the change");
    expect(value).toHaveValue(5000);
    expect(fetchHabits).toHaveBeenLastCalledWith(
      `/api/habits/${id}/entries/${today}`,
      expect.objectContaining({
        method: "PUT",
        body: '{"value":5000}',
      }),
    );
    fetchHabits
      .mockResolvedValueOnce(Response.json(saved))
      .mockResolvedValueOnce(Response.json({ ...list, todayEntries: [saved] }));
    fireEvent.click(row.getByRole("button", { name: "Save" }));
    expect(await row.findByText("Complete")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
    expect(client.getQueriesData({ queryKey: ["planner-session", "owner"] })).toEqual([]);
  });
});

describe("Streaks and heatmap access", () => {
  const complete: SavedHabitEntry = {
    habitId: id,
    date: today,
    type: "quantity",
    value: 5000,
    target: 5000,
    complete: true,
  };

  it("clears progress on sign-out, ignores its late response and rereads it for a new session", async () => {
    let respond: ((response: Response) => void) | undefined;
    fetchHabits.mockResolvedValueOnce(Response.json(list)).mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        respond = resolve;
      }),
    );
    const { client } = await openHabits();
    act(() => auth.emit(owner));
    const history = within(await screen.findByRole("region", { name: "Habit history" }));
    fireEvent.click(history.getByRole("button", { name: "Streaks and heatmap" }));
    expect(await history.findByRole("status")).toHaveTextContent("Loading progress");

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await screen.findByRole("button", { name: "Sign in with Google" });
    expect(screen.queryByRole("grid")).toBeNull();
    await act(async () => respond?.(Response.json({ entries: [complete] })));
    expect(entryReads()[0]?.[1]?.signal?.aborted).toBe(true);
    expect(client.getQueriesData({ queryKey: ["planner-session", "owner"] })).toEqual([]);

    // The same owner back inside the freshness window gets a new session, not the cleared result.
    fetchHabits
      .mockResolvedValueOnce(Response.json(list))
      .mockResolvedValueOnce(Response.json({ entries: [complete] }));
    act(() => auth.emit(owner));
    const reopened = within(await screen.findByRole("region", { name: "Habit history" }));
    fireEvent.click(reopened.getByRole("button", { name: "Streaks and heatmap" }));
    await screen.findByRole("grid");
    expect(entryReads()).toHaveLength(2);
    expect(figure("Current streak").getByText("1")).toBeInTheDocument();
  });

  it("ends access when the lifetime read is rejected and leaves nothing behind", async () => {
    fetchHabits
      .mockResolvedValueOnce(Response.json(list))
      .mockResolvedValueOnce(new Response(null, { status: 403 }));
    const { client } = await openHabits();
    act(() => auth.emit(owner));
    const history = within(await screen.findByRole("region", { name: "Habit history" }));
    fireEvent.click(history.getByRole("button", { name: "Streaks and heatmap" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("does not have access");
    expect(screen.queryByRole("grid")).toBeNull();
    expect(screen.queryByRole("region", { name: "Habit history" })).toBeNull();
    expect(client.getQueriesData({ queryKey: ["planner-session", "owner"] })).toEqual([]);
  });

  it("discards a late lifetime response after account replacement", async () => {
    let respond: ((response: Response) => void) | undefined;
    fetchHabits.mockResolvedValueOnce(Response.json(list)).mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        respond = resolve;
      }),
    );
    const { client } = await openHabits();
    act(() => auth.emit(owner));
    const history = within(await screen.findByRole("region", { name: "Habit history" }));
    fireEvent.click(history.getByRole("button", { name: "Streaks and heatmap" }));
    await history.findByRole("status");
    vi.mocked(verifySession).mockRejectedValueOnce(new AuthAccessError(403));
    act(() => auth.emit({ ...owner, uid: "other" }));
    await screen.findByRole("alert");
    await act(async () => respond?.(Response.json({ entries: [complete] })));
    expect(fetchHabits.mock.calls[1]?.[1]?.signal?.aborted).toBe(true);
    expect(client.getQueriesData({ queryKey: ["planner-session", "owner"] })).toEqual([]);
    expect(client.getQueriesData({ queryKey: ["planner-session", "other"] })).toEqual([]);
    expect(screen.queryByRole("grid")).toBeNull();
    expect(screen.queryByRole("region", { name: "Habit history" })).toBeNull();
  });
});

describe("Streaks and heatmap after writes", () => {
  it("moves streaks and the heatmap with saves, corrections and clears", async () => {
    const first = "2026-12-01";
    const prior = "2026-12-06";
    const { repo } = memoryApi();
    const habit = await repo.create({ name: "Walk", type: "quantity", target: 5000 }, () => first);
    // A three-day run from the start date, then a gap, then one completed day.
    for (const date of ["2026-12-01", "2026-12-02", "2026-12-03", prior]) {
      await repo.save(habit.id, date, { value: 5000 }, () => date);
    }
    await openHabits();
    act(() => auth.emit(owner));
    await loadWalkHistory(prior);
    await openProgress();
    expect(figure("Current streak").getByText("1")).toBeInTheDocument();
    expect(figure("Longest streak").getByText("3")).toBeInTheDocument();
    expect(cell(prior)).toHaveAccessibleName(/2026: 5,000 \/ 5,000 · Complete$/);
    expect(cell(today)).toHaveAccessibleName(/2026: No entry$/);

    // A save from the Today card reaches both views once the API confirms it.
    const row = within(screen.getByRole("region", { name: "Walk" }));
    fireEvent.change(row.getByLabelText("Value for Walk"), { target: { value: "6000" } });
    fireEvent.click(row.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(cell(today)).toHaveAttribute("data-state", "complete"));
    expect(cell(today)).toHaveAccessibleName(/2026: 6,000 \/ 5,000 · Complete$/);
    expect(figure("Current streak").getByText("2")).toBeInTheDocument();
    expect(figure("Longest streak").getByText("3")).toBeInTheDocument();
    await waitFor(() =>
      expect(editor(historyRegion(), today).getByRole("status")).toHaveTextContent(
        "6,000 / 5,000 · Complete",
      ),
    );

    // A correction in the editor re-scores that day for progress too.
    fireEvent.click(historyRegion().getByRole("button", { name: /5,000 \/ 5,000/ }));
    fireEvent.change(editor(historyRegion(), prior).getByLabelText("Value for Walk"), {
      target: { value: "4500" },
    });
    fireEvent.click(editor(historyRegion(), prior).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(cell(prior)).toHaveAttribute("data-state", "incomplete"));
    expect(cell(prior)).toHaveAccessibleName(/2026: 4,500 \/ 5,000 · Incomplete$/);
    expect(figure("Current streak").getByText("1")).toBeInTheDocument();
    expect(figure("Longest streak").getByText("3")).toBeInTheDocument();

    // Clearing today's entry leaves no run ending on today or yesterday; the old one stays the longest.
    fireEvent.click(historyRegion().getByRole("button", { name: /6,000 \/ 5,000/ }));
    const clear = () => editor(historyRegion(), today).getByRole("button", { name: "Clear entry" });
    await waitFor(() => expect(clear()).toBeEnabled());
    fireEvent.click(clear());
    await waitFor(() => expect(cell(today)).toHaveAttribute("data-state", "missing"));
    expect(cell(today)).toHaveAccessibleName(/2026: No entry$/);
    expect(figure("Current streak").getByText("0")).toBeInTheDocument();
    expect(figure("Longest streak").getByText("3")).toBeInTheDocument();
    await waitFor(() =>
      expect(editor(historyRegion(), today).getByRole("status")).toHaveTextContent("No entry"),
    );
  });

  it("keeps each day's own target in both views across a target revision", async () => {
    const first = "2026-12-05";
    const prior = "2026-12-06";
    let clock = new Date("2026-12-06T20:00:00Z");
    const { repo } = memoryApi(() => clock);
    // Tracked from a day earlier, so progress reads a longer range than the editor does.
    const habit = await repo.create({ name: "Walk", type: "quantity", target: 5000 }, () => first);
    await repo.save(habit.id, prior, { value: 4500 }, () => prior);
    // Lowered on the prior date, so the new target governs today and the old one that date.
    await repo.change(habit.id, { action: "setTarget", target: 4000 }, () => prior);
    await repo.save(habit.id, today, { value: 4500 }, () => today);
    const page = await openHabits();
    act(() => auth.emit(owner));
    await loadWalkHistory(prior);
    await openProgress();
    expect(figure("Current streak").getByText("1")).toBeInTheDocument();
    expect(figure("Longest streak").getByText("1")).toBeInTheDocument();
    expect(cell(prior)).toHaveAccessibleName(/2026: 4,500 \/ 5,000 · Incomplete$/);
    expect(cell(today)).toHaveAccessibleName(/2026: 4,500 \/ 4,000 · Complete$/);
    fireEvent.click(historyRegion().getByRole("button", { name: /4,500 \/ 5,000/ }));
    expect(editor(historyRegion(), prior).getByRole("status")).toHaveTextContent(
      "4,500 / 5,000 · Incomplete",
    );
    fireEvent.click(historyRegion().getByRole("button", { name: /4,500 \/ 4,000/ }));
    expect(editor(historyRegion(), today).getByRole("status")).toHaveTextContent(
      "4,500 / 4,000 · Complete",
    );

    // A later revision starts tomorrow and re-scores neither saved day.
    fireEvent.change(historyRegion().getByLabelText("New target"), { target: { value: "3000" } });
    fireEvent.click(historyRegion().getByRole("button", { name: "Change target" }));
    await historyRegion().findByText(/Target 3,000 starts/);
    await waitFor(() => {
      expect(entryReads()).toHaveLength(4);
      expect(cell(prior)).toHaveAccessibleName(/2026: 4,500 \/ 5,000 · Incomplete$/);
      expect(cell(today)).toHaveAccessibleName(/2026: 4,500 \/ 4,000 · Complete$/);
    });

    // A day on, the revision governs the new date while the earlier days keep their own targets.
    clock = new Date("2026-12-07T20:00:00Z");
    page.unmount();
    await openHabits();
    act(() => auth.emit(owner));
    await loadWalkHistory(prior);
    await openProgress();
    const row = within(screen.getByRole("region", { name: "Walk" }));
    expect(row.getByText("Target 3,000")).toBeInTheDocument();
    fireEvent.change(row.getByLabelText("Value for Walk"), { target: { value: "4500" } });
    fireEvent.click(row.getByRole("button", { name: "Save" }));
    const next = "2026-12-08";
    await waitFor(() => expect(cell(next)).toHaveAttribute("data-state", "complete"));
    expect(cell(next)).toHaveAccessibleName(/2026: 4,500 \/ 3,000 · Complete$/);
    expect(cell(prior)).toHaveAccessibleName(/2026: 4,500 \/ 5,000 · Incomplete$/);
    expect(cell(today)).toHaveAccessibleName(/2026: 4,500 \/ 4,000 · Complete$/);
    expect(figure("Current streak").getByText("2")).toBeInTheDocument();
    expect(figure("Longest streak").getByText("2")).toBeInTheDocument();
    await waitFor(() =>
      expect(editor(historyRegion(), next).getByRole("status")).toHaveTextContent(
        "4,500 / 3,000 · Complete",
      ),
    );
  });

  it("closes the final streak on the archive date and reopens it after a correction", async () => {
    const first = "2026-11-30";
    const { repo } = memoryApi();
    const habit = await repo.create({ name: "Walk", type: "quantity", target: 5000 }, () => first);
    for (let date = first; date < today; date = nextCalendarDate(date)) {
      await repo.save(habit.id, date, { value: 5000 }, () => date);
    }
    await openHabits();
    act(() => auth.emit(owner));
    await loadWalkHistory(first);
    await openProgress();
    expect(figure("Current streak").getByText("7")).toBeInTheDocument();
    expect(figure("Longest streak").getByText("7")).toBeInTheDocument();

    // Archiving an unfinished today closes the day at once; the seven days stay the longest run.
    fireEvent.click(historyRegion().getByRole("button", { name: "Archive habit" }));
    await waitFor(() =>
      expect(historyRegion().getByLabelText("Habit")).toHaveTextContent("Walk (archived)"),
    );
    await waitFor(() => {
      expect(figure("Final streak").getByText("0")).toBeInTheDocument();
      expect(cell("2026-12-08")).toHaveAccessibleName(
        /2026: Not tracked · after this habit was archived$/,
      );
    });
    expect(screen.queryByRole("group", { name: "Current streak" })).toBeNull();
    expect(figure("Longest streak").getByText("7")).toBeInTheDocument();
    expect(cell(today)).toHaveAccessibleName(/2026: No entry$/);

    // Completing the archive date afterwards carries the run through it.
    fireEvent.change(editor(historyRegion(), today).getByLabelText("Value for Walk"), {
      target: { value: "5000" },
    });
    fireEvent.click(editor(historyRegion(), today).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(figure("Final streak").getByText("8")).toBeInTheDocument());
    expect(figure("Longest streak").getByText("8")).toBeInTheDocument();
    expect(cell(today)).toHaveAttribute("data-state", "complete");
  });

  it("keeps confirmed progress after a failed write and tells zero and false from a missing day", async () => {
    const first = "2026-12-04";
    const { repo } = memoryApi();
    const read = await repo.create({ name: "Read", type: "boolean" }, () => first);
    const habit = await repo.create({ name: "Walk", type: "quantity", target: 5000 }, () => first);
    await repo.save(read.id, first, { value: true }, () => first);
    await repo.save(read.id, "2026-12-05", { value: false }, () => "2026-12-05");
    await repo.save(habit.id, "2026-12-05", { value: 0 }, () => "2026-12-05");
    await openHabits();
    act(() => auth.emit(owner));
    await openProgress();
    // A recorded false is an incomplete day, apart from the day after it that has no entry.
    expect(cell(first)).toHaveAttribute("data-state", "complete");
    expect(cell("2026-12-05")).toHaveAttribute("data-state", "incomplete");
    expect(cell("2026-12-05")).toHaveAccessibleName(/2026: Incomplete$/);
    expect(cell("2026-12-06")).toHaveAttribute("data-state", "missing");
    expect(cell("2026-12-06")).toHaveAccessibleName(/2026: No entry$/);
    expect(figure("Current streak").getByText("0")).toBeInTheDocument();
    expect(figure("Longest streak").getByText("1")).toBeInTheDocument();

    await searchHabit(historyRegion().getByLabelText("Habit"), habit.name);
    await loadWalkHistory(first);
    await openProgress();
    // A recorded zero is named as recorded, in the calendar and in the editor alike.
    expect(cell("2026-12-05")).toHaveAttribute("data-state", "incomplete");
    expect(cell("2026-12-05")).toHaveAccessibleName(/2026: 0 \/ 5,000 · Incomplete$/);
    expect(cell("2026-12-06")).toHaveAccessibleName(/2026: No entry$/);
    const zero = historyRegion().getByRole("button", { name: /0 \/ 5,000 · Incomplete/ });
    expect(
      historyRegion().getAllByRole("button", { name: /0 \/ 5,000 · Incomplete/ }),
    ).toHaveLength(1);
    fireEvent.click(zero);
    expect(editor(historyRegion(), "2026-12-05").getByRole("status")).toHaveTextContent(
      "0 / 5,000 · Incomplete",
    );

    // A refused write leaves both views on the confirmed result and keeps the draft.
    fireEvent.change(historyRegion().getByLabelText("Entry date"), {
      target: { value: "2026-12-06" },
    });
    const edit = editor(historyRegion(), "2026-12-06");
    fireEvent.change(edit.getByLabelText("Value for Walk"), { target: { value: "5000" } });
    const reads = entryReads().length;
    fetchHabits.mockResolvedValueOnce(new Response(null, { status: 503 }));
    fireEvent.click(edit.getByRole("button", { name: "Save" }));
    expect(await edit.findByRole("alert")).toHaveTextContent("Could not save the change");
    expect(edit.getByLabelText("Value for Walk")).toHaveValue(5000);
    expect(edit.getByRole("status")).toHaveTextContent("No entry");
    expect(cell("2026-12-06")).toHaveAttribute("data-state", "missing");
    expect(entryReads()).toHaveLength(reads);

    // The retry confirms, and both views move together.
    fireEvent.click(edit.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(cell("2026-12-06")).toHaveAttribute("data-state", "complete"));
    expect(figure("Current streak").getByText("1")).toBeInTheDocument();
    await waitFor(() =>
      expect(edit.getByRole("status")).toHaveTextContent("5,000 / 5,000 · Complete"),
    );
  });
});

describe("Habit tags", () => {
  const work = { id: "550e8400-e29b-41d4-a716-446655440010", name: "work", color: "#2563EB" };
  const learning = {
    id: "550e8400-e29b-41d4-a716-446655440011",
    name: "learning",
    color: "#7C3AED",
  };
  const health = {
    id: "550e8400-e29b-41d4-a716-446655440012",
    name: "health",
    color: "#059669",
  };

  it("assigns tags at creation, shows them on Today, and edits them in History without touching entries", async () => {
    const { repo, tags } = memoryApi();
    const focus = await tags.create({ name: "focus", color: "#2563EB" });
    const study = await tags.create({ name: "study", color: "#7C3AED" });
    const page = await openHabits();
    act(() => auth.emit(owner));
    const form = within(await screen.findByRole("region", { name: "New habit" }));
    fireEvent.change(form.getByLabelText("Name"), { target: { value: "Read" } });
    await searchOption(form.getByLabelText("Add a tag"), focus.name);
    fireEvent.click(form.getByRole("button", { name: "Add habit" }));
    const row = within(await screen.findByRole("region", { name: "Read" }));
    expect(await row.findByRole("list", { name: "Tags" })).toHaveTextContent("focus");

    // One completed day, so any later effect on streaks or the heatmap would be visible.
    await chooseOption(row.getByLabelText("Status for Read"), "Done");
    fireEvent.click(row.getByRole("button", { name: "Save" }));
    await row.findByText("Complete");
    await openProgress();
    expect(figure("Current streak").getByText("1")).toBeInTheDocument();
    expect(cell(today)).toHaveAttribute("data-state", "complete");
    expect(entryWrites()).toBe(1);

    // Tags are edited for the whole habit in History settings.
    const picker = settingsPicker();
    await picker.findByRole("button", { name: "Remove focus" });
    fireEvent.click(picker.getByRole("button", { name: "Remove focus" }));
    await searchOption(picker.getByLabelText("Add a tag"), study.name);
    fireEvent.click(historyRegion().getByRole("button", { name: "Save tags" }));
    await waitFor(() => expect(row.getByRole("list", { name: "Tags" })).toHaveTextContent("study"));
    expect(patches()).toEqual([{ action: "setTags", tagIds: [study.id], tagRevision: 0 }]);
    // The retag rewrote no entry, so streaks and the heatmap are exactly as before.
    expect(entryWrites()).toBe(1);
    expect(figure("Current streak").getByText("1")).toBeInTheDocument();
    expect(cell(today)).toHaveAttribute("data-state", "complete");
    await waitFor(() =>
      expect(historyRegion().queryByRole("button", { name: "Save tags" })).toBeNull(),
    );

    // Archiving keeps the tags editable and the archive date in force.
    fireEvent.click(historyRegion().getByRole("button", { name: "Archive habit" }));
    await waitFor(() =>
      expect(historyRegion().getByLabelText("Habit")).toHaveTextContent("Read (archived)"),
    );
    expect(screen.queryByRole("region", { name: "Read" })).not.toBeInTheDocument();
    const archived = settingsPicker();
    await archived.findByRole("button", { name: "Remove study" });
    await searchOption(archived.getByLabelText("Add a tag"), focus.name);
    fireEvent.click(historyRegion().getByRole("button", { name: "Save tags" }));
    await waitFor(() =>
      expect(historyRegion().queryByRole("button", { name: "Save tags" })).toBeNull(),
    );
    const saved = (await repo.list(today)).habits[0];
    expect(saved).toMatchObject({
      archivedDate: today,
      tagIds: [study.id, focus.id],
      tagRevision: 2,
    });
    const habitId = saved?.id;
    if (!habitId) throw new Error("Missing saved habit");
    expect(await repo.history(habitId, { from: today, to: today })).toMatchObject([
      { value: true, complete: true },
    ]);

    // The archived habit's tags survive a reload.
    page.unmount();
    await openHabits();
    act(() => auth.emit(owner));
    const reopened = within(await screen.findByRole("region", { name: "Habit history" }));
    await waitFor(() =>
      expect(reopened.getByLabelText("Habit")).toHaveTextContent("Read (archived)"),
    );
    const afterReload = within(reopened.getByRole("group", { name: "Tags" }));
    expect(
      afterReload.getAllByRole("button", { name: /^Remove (study|focus)$/ }).length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("keeps a tag draft through an unavailable tag and a conflict so each can be reviewed", async () => {
    fetchHabits.mockResolvedValueOnce(
      Response.json({ ...list, habits: [{ ...walk, tagIds: [work.id], tagRevision: 1 }] }),
    );
    catalog.mockResolvedValueOnce(Response.json([work, learning]));
    await openHabits();
    act(() => auth.emit(owner));
    await screen.findByRole("region", { name: "Habit history" });
    const picker = settingsPicker();
    await picker.findByRole("button", { name: "Remove work" });

    // The API reports a tag deleted in another tab: the catalog refreshes and the rest of the draft stays.
    fetchHabits.mockResolvedValueOnce(
      Response.json(
        {
          error:
            "A selected tag is no longer in your catalog. Refresh your tags and review the selection.",
          field: "tagIds",
        },
        { status: 400 },
      ),
    );
    catalog.mockResolvedValueOnce(Response.json([learning, health]));
    await searchOption(picker.getByLabelText("Add a tag"), learning.name);
    fireEvent.click(historyRegion().getByRole("button", { name: "Save tags" }));
    const alert = await historyRegion().findByRole("alert");
    expect(alert).toHaveTextContent("no longer in your catalog");
    expect(alert).toHaveTextContent("Your other selections are kept");
    expect(catalog).toHaveBeenCalledTimes(2);
    expect(await picker.findByRole("button", { name: "Remove unavailable tag" })).toBeVisible();
    expect(picker.getByRole("button", { name: "Remove learning" })).toBeVisible();
    expect(picker.getByRole("status")).toHaveTextContent(
      "1 selected tag is no longer in your catalog",
    );
    // Nothing is resubmitted on the owner's behalf.
    expect(patches()).toHaveLength(1);

    // The lost tag is removed by hand. The retry then meets a newer save, which is fetched for comparison.
    fireEvent.click(picker.getByRole("button", { name: "Remove unavailable tag" }));
    fetchHabits.mockResolvedValueOnce(
      Response.json(
        {
          error: "This habit's tags were changed by another save. Review them before saving again.",
        },
        { status: 409 },
      ),
    );
    fetchHabits.mockResolvedValueOnce(
      Response.json({ ...list, habits: [{ ...walk, tagIds: [health.id], tagRevision: 2 }] }),
    );
    fireEvent.click(historyRegion().getByRole("button", { name: "Save tags" }));
    await waitFor(() =>
      expect(historyRegion().getByRole("alert")).toHaveTextContent(
        "Another save changed this habit",
      ),
    );
    await within(historyRegion().getByRole("alert")).findByText("health");
    expect(historyRegion().getByRole("button", { name: "Save tags" })).toBeDisabled();
    expect(picker.getByRole("button", { name: "Remove learning" })).toBeVisible();
    expect(patches()).toHaveLength(2);

    // "Keep my draft" retries against the refreshed revision. Nothing is sent before that choice.
    fetchHabits.mockResolvedValueOnce(
      Response.json({ ...walk, tagIds: [learning.id], tagRevision: 3 }),
    );
    fetchHabits.mockResolvedValueOnce(
      Response.json({ ...list, habits: [{ ...walk, tagIds: [learning.id], tagRevision: 3 }] }),
    );
    fireEvent.click(historyRegion().getByRole("button", { name: "Keep my draft" }));
    await waitFor(() => expect(historyRegion().queryByRole("alert")).toBeNull());
    expect(patches()).toEqual([
      { action: "setTags", tagIds: [work.id, learning.id], tagRevision: 1 },
      { action: "setTags", tagIds: [learning.id], tagRevision: 1 },
      { action: "setTags", tagIds: [learning.id], tagRevision: 2 },
    ]);
    await waitFor(() =>
      expect(historyRegion().queryByRole("button", { name: "Save tags" })).toBeNull(),
    );
    expect(picker.queryByRole("button", { name: "Remove unavailable tag" })).toBeNull();
  });

  it("leaves saved tags alone when a draft is cancelled", async () => {
    fetchHabits.mockResolvedValueOnce(
      Response.json({ ...list, habits: [{ ...walk, tagIds: [work.id], tagRevision: 4 }] }),
    );
    catalog.mockResolvedValueOnce(Response.json([work, learning]));
    await openHabits();
    act(() => auth.emit(owner));
    await screen.findByRole("region", { name: "Habit history" });
    const picker = settingsPicker();
    await picker.findByRole("button", { name: "Remove work" });
    // Nothing is pending until the owner changes the selection.
    expect(picker.queryByRole("button", { name: "Save tags" })).toBeNull();
    fireEvent.click(picker.getByRole("button", { name: "Remove work" }));
    await searchOption(picker.getByLabelText("Add a tag"), learning.name);
    fireEvent.click(historyRegion().getByRole("button", { name: "Cancel" }));
    await picker.findByRole("button", { name: "Remove work" });
    expect(picker.queryByRole("button", { name: "Remove learning" })).toBeNull();
    expect(picker.queryByRole("button", { name: "Save tags" })).toBeNull();
    expect(patches()).toEqual([]);
  });
});
