import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { RouterProvider } from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHabitRepository } from "../../api/src/habits/habit-repository";
import { createHabitRoutes } from "../../api/src/habits/habit-routes";
import { memoryFirestore } from "../../api/tests/memory-firestore";
import { AuthAccessError, verifySession } from "@/features/auth/session-query";
import { allowOwner, authObserver, owner } from "./auth-harness";
import { createTestRouter, renderWithQuery, testQueryClient } from "./test-utils";

vi.mock("@/features/auth/auth-client", async (original) => ({
  ...(await original<typeof import("@/features/auth/auth-client")>()),
  observeAuth: vi.fn(),
  signOutOfGoogle: vi.fn(),
}));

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
  type: "quantity",
  target: 5000,
  pendingTarget: null,
};
const list = { today, timeZone: "Asia/Kolkata", habits: [walk], todayEntries: [] };
let auth: ReturnType<typeof authObserver>;
const fetchHabits = vi.fn<typeof fetch>();

beforeEach(() => {
  auth = authObserver();
  allowOwner();
  vi.stubGlobal("fetch", fetchHabits);
});

afterEach(() => {
  cleanup();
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

function memoryApi() {
  const { db, data } = memoryFirestore();
  const routes = createHabitRoutes(
    async () => ({ sub: owner.uid }),
    async (_env, uid) => createHabitRepository(db, uid),
    () => new Date("2026-12-06T20:00:00Z"),
  );
  const env = {
    FIREBASE_PROJECT_ID: "demo-addat",
    ALLOWED_FIREBASE_UID: owner.uid,
    OWNER_TIME_ZONE: "Asia/Kolkata",
  };
  fetchHabits.mockImplementation(async (input, init) => {
    const path = String(input).replace(/^\/api/, "");
    return routes.request(path, init, env);
  });
  return { repo: createHabitRepository(db, owner.uid), data };
}

async function loadWalkHistory() {
  const history = within(await screen.findByRole("region", { name: "Habit history" }));
  fireEvent.click(history.getByRole("button", { name: "Load history" }));
  return history.findByLabelText("Value for Walk");
}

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
    fireEvent.change(screen.getByLabelText("Type"), { target: { value: "quantity" } });
    fireEvent.change(screen.getByLabelText("Daily target"), { target: { value: "5000" } });
    fireEvent.click(screen.getByRole("button", { name: "Add habit" }));
    const walkRow = within(await screen.findByRole("region", { name: "Walk 5,000 steps" }));

    fireEvent.change(read.getByLabelText("Status for Read"), { target: { value: "true" } });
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
    expect(readAfterReload.getByLabelText("Status for Read")).toHaveValue("true");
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
    await history.findByRole("option", { name: "Walk (archived)" });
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
    expect(reopened.getByRole("option", { name: "Walk (archived)" })).toBeInTheDocument();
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
    fireEvent.change(history.getByLabelText("Habit"), { target: { value: secondId } });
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
