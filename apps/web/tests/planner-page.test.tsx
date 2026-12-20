import { saveMilestoneSchema } from "@repo/schemas/milestone";
import type { Milestone } from "@repo/schemas/milestone";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { RouterProvider } from "@tanstack/react-router";
import { weekDates } from "@repo/domain/iso-week";
import type { Plan, Task } from "@repo/schemas/planner";
import { allowOwner, authObserver, owner } from "./auth-harness";
import { createTestRouter, renderWithQuery, testQueryClient } from "./test-utils";
vi.mock("@/features/auth/auth-client", () => ({
  observeAuth: vi.fn(),
  signOutOfGoogle: vi.fn(),
  signInWithGoogle: vi.fn(),
}));
vi.mock("@/features/auth/session-query", async (original) => ({
  ...(await original<typeof import("@/features/auth/session-query")>()),
  verifySession: vi.fn(),
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});
const monday = "2026-12-28",
  date = "2026-12-30",
  id = crypto.randomUUID();
const task: Task = {
  date,
  id,
  revision: 1,
  title: "Read",
  done: false,
  skipped: false,
  templateId: null,
  templateRevision: null,
};
const empty: Plan = {
  today: monday,
  timeZone: "UTC",
  monday,
  dates: weekDates(monday),
  label: "2026-W53",
  text: { revision: 1, notes: "Note", focus: "Work" },
  tasks: [],
  templates: [],
};
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const fill = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
async function open(initial: Plan = empty) {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-28T12:00:00Z"));
  const auth = authObserver();
  allowOwner();
  const api = vi.fn<typeof fetch>(async (_, options) =>
    Response.json(options?.method === "GET" ? initial : { revision: 2 }),
  );
  const confirm = vi.fn(() => true);
  vi.stubGlobal("confirm", confirm);
  vi.stubGlobal("fetch", api);
  const router = createTestRouter("/planner"),
    client = testQueryClient();
  await router.load();
  renderWithQuery(<RouterProvider router={router} />, client);
  expect(api).not.toHaveBeenCalled();
  act(() => auth.emit(owner));
  await screen.findByText("2026-W53", {}, { timeout: 5000 });
  return { auth, api, confirm, router, client };
}
it("navigates and clears a saved field after comparing a conflict", async () => {
  const plan = structuredClone(empty);
  const { api, confirm } = await open(plan);
  click("Edit Weekly notes");
  fill("Weekly notes", "Draft");
  confirm.mockReturnValueOnce(false);
  click("Next week");
  expect(screen.getByDisplayValue("Draft")).toBeVisible();
  plan.text = { revision: 2, notes: "Other tab", focus: "Work" };
  api.mockResolvedValueOnce(Response.json({}, { status: 409 }));
  click("Save");
  await screen.findByText("Keep my draft");
  expect(screen.getByDisplayValue("Draft")).toBeVisible();
  expect(screen.getByRole("alert")).toHaveTextContent("Other tab");
  click("Keep my draft");
  fill("Weekly notes", "");
  plan.text.notes = "";
  click("Save");
  await screen.findByText("Add notes for this week");
  expect(
    api.mock.calls.some(([, o]) => o?.body === JSON.stringify({ revision: 2, notes: "" })),
  ).toBe(true);
  const next = { ...plan, monday: "2027-01-04", label: "2027-W01", dates: weekDates("2027-01-04") };
  api.mockResolvedValueOnce(Response.json(next));
  click("Next week");
  await screen.findByText("2027-W01");
  click("Previous week");
  await screen.findByText("2026-W53");
  fill("Jump to date", "2027-01-04");
  await screen.findByText("2027-W01");
  fill("Jump to date", "2027-01-01");
  await screen.findByText("Add notes for this week");
});
it("edits one-offs independently, confirms deletion and retries failed saves", async () => {
  const plan = { ...empty, tasks: [task, { ...task, id: crypto.randomUUID() }] };
  const { api, confirm } = await open(plan);
  click("Add task on Wednesday");
  expect(screen.getByLabelText("Date")).toHaveValue(date);
  click("Cancel");
  click("Add task");
  fill("Title", "Walk");
  fill("Date", date);
  click("Save");
  await waitFor(() => expect(screen.queryByLabelText("Title")).toBeNull());
  expect(api.mock.calls.some(([, o]) => String(o?.body).includes(date))).toBe(true);
  const first = screen.getAllByRole("checkbox")[0];
  if (!first) throw Error();
  api.mockRejectedValueOnce(Error());
  fireEvent.click(first);
  await screen.findByRole("alert");
  expect(first).not.toBeChecked();
  click("Retry");
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  const edit = screen.getAllByLabelText("Edit Read")[0],
    remove = screen.getAllByLabelText("Delete Read")[0];
  if (!edit || !remove) throw Error();
  fireEvent.click(edit);
  fill("Date", "2027-01-05");
  click("Save");
  await waitFor(() => expect(screen.queryByLabelText("Title")).toBeNull());
  expect(api.mock.calls.some(([, o]) => String(o?.body).includes("2027-01-05"))).toBe(true);
  confirm.mockReturnValueOnce(false);
  fireEvent.click(remove);
  expect(api.mock.calls.some(([, o]) => o?.method === "DELETE")).toBe(false);
  api.mockResolvedValueOnce(new Response(null, { status: 204 }));
  fireEvent.click(remove);
  await waitFor(() => expect(api.mock.calls.some(([, o]) => o?.method === "DELETE")).toBe(true));
});
it("separates scheduled actions from a single date and restores skipped work", async () => {
  const row = { ...task, id: id + "_" + date, templateId: id, templateRevision: 1 };
  const plan = {
    ...empty,
    tasks: [row],
    templates: [
      {
        id,
        revision: 1,
        weekday: 3,
        start: date,
        stop: null,
        titles: [
          { title: "Read", date },
          { title: "Review", date: "2027-01-06" },
        ],
      },
    ],
  };
  const { api, confirm } = await open(plan);
  expect(screen.getByText(/Review · From/)).toBeVisible();
  click("+ New template");
  expect(screen.getByLabelText("First date")).toHaveAttribute("min", monday);
  fill("First date", "2027-01-01");
  expect(screen.getByText(/Repeats every Friday/)).toBeVisible();
  click("Cancel");
  click("Rename template");
  fill("Title", "Books");
  click("Save");
  await waitFor(() => expect(screen.queryByLabelText("Title")).toBeNull());
  click("Stop template");
  click("Save");
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining(date));
  await waitFor(() => expect(screen.queryByText("Save")).toBeNull());
  click("Rename once Read");
  fill("Title", "Book");
  click("Save");
  await waitFor(() => expect(screen.queryByLabelText("Title")).toBeNull());
  row.skipped = true;
  click("Skip");
  await screen.findByText("Skipped");
  row.skipped = false;
  click("Restore");
  await screen.findByText("Skip");
  expect(
    api.mock.calls.filter(
      ([url, o]) => String(url).includes("/occurrences/") && o?.method === "PUT",
    ),
  ).toHaveLength(3);
});
it.each([401, 403])("clears the current draft on %s", async (status) => {
  const { api } = await open();
  click("Edit Weekly notes");
  fill("Weekly notes", "private");
  api.mockResolvedValueOnce(Response.json({}, { status }));
  click("Save");
  await waitFor(() => expect(screen.queryByText("Work")).toBeNull());
  expect(screen.queryByDisplayValue("private")).toBeNull();
});
it.each(["replace", "sign out", "leave"])("drops drafts and late writes on %s", async (action) => {
  const { api, auth, router, client } = await open();
  click("Edit Weekly notes");
  fill("Weekly notes", "private");
  let resolve: ((r: Response) => void) | undefined;
  api.mockImplementationOnce(
    () =>
      new Promise<Response>((r) => {
        resolve = r;
      }),
  );
  click("Save");
  await waitFor(() => expect(api).toHaveBeenCalledTimes(2));
  if (action === "replace") act(() => auth.emit({ ...owner, uid: "other" }));
  else if (action === "leave")
    await act(async () => {
      await router.navigate({ to: "/about" });
    });
  else click("Sign out");
  await waitFor(() => expect(screen.queryByDisplayValue("private")).toBeNull());
  await act(async () => resolve?.(Response.json({ revision: 2 })));
  expect(client.getQueriesData({ queryKey: ["planner-session", "owner"] })).toHaveLength(0);
});
it("reopens a completed occurrence before skipping, then edits a survivor as a one-off", async () => {
  const row: Task = {
    ...task,
    id: id + "_" + date,
    templateId: id,
    templateRevision: 1,
    done: true,
    title: "Saved title",
  };
  const plan = { ...empty, tasks: [row] };
  const { api } = await open(plan);
  expect(screen.queryByText("Skip")).toBeNull();
  row.done = false;
  fireEvent.click(screen.getByRole("checkbox"));
  await screen.findByText("Skip");
  row.templateId = null;
  row.templateRevision = 2;
  row.done = true;
  click("Today");
  await waitFor(() => expect(api.mock.calls.length).toBeGreaterThan(2));
  await screen.findByText("Delete");
  click("Edit Saved title");
  expect(screen.getByLabelText("Date")).toHaveValue(date);
  expect(screen.getByLabelText("Title")).toHaveValue("Saved title");
  click("Cancel");
  fireEvent.click(screen.getByRole("checkbox"));
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([url, o]) =>
          String(url).includes("/tasks/") && String(o?.body).includes('"templateRevision":2'),
      ),
    ).toBe(true),
  );
});

const goal: Milestone = {
  id,
  year: "2028",
  title: "Race",
  notes: "Training",
  targetDate: "2028-02-29",
  revision: 1,
  done: false,
};
async function annual(items: Milestone[] = [goal], current = "2028", failure = false) {
  const harness = await open();
  const { api } = harness;
  const records = new Map(items.map((item) => [item.id, item]));
  api.mockImplementation(async (url, options) => {
    const { pathname, searchParams } = new URL(String(url), "https://example.com");
    if (pathname.endsWith("/week")) return Response.json(empty);
    if (options?.method === "GET") {
      const year = searchParams.get("year") ?? current;
      return Response.json({
        year,
        today: current + "-03-01",
        timeZone: "UTC",
        milestones: [...records.values()].filter((item) => item.year === year),
      });
    }
    const key = pathname.split("/").at(-1);
    if (!key) throw Error("Missing ID");
    if (options?.method === "DELETE") {
      records.delete(key);
      return new Response(null, { status: 204 });
    }
    const value = saveMilestoneSchema.parse(JSON.parse(String(options?.body)));
    const revision = value.revision + 1;
    records.set(key, { id: key, ...value, revision });
    return Response.json({ revision });
  });
  if (failure) api.mockRejectedValueOnce(Error("offline"));
  click("Year");
  await screen.findByText(failure ? /Could not refresh this year/ : "Milestones for " + current);
  return { ...harness, records };
}

it("remembers each planner selection and queries only the active view", async () => {
  const { api } = await annual();
  expect(api.mock.calls.map(([path]) => path)).toEqual([
    "/api/planner/week",
    "/api/planner/milestones",
  ]);
  click("Previous year");
  await screen.findByText("Milestones for 2027");
  click("Week");
  await screen.findByText("2026-W53");
  expect(api).toHaveBeenCalledTimes(3);
  click("Year");
  await screen.findByText("Milestones for 2027");
  expect(api).toHaveBeenCalledTimes(3);
  click("Next year");
  await screen.findByText("Milestones for 2028");
  click("Next year");
  await screen.findByText("Milestones for 2029");
  click("This year");
  await screen.findByText("Milestones for 2028");
  cleanup();
  const fresh = await open();
  expect(fresh.api).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Week" })).toHaveAttribute("aria-pressed", "true");
});
it.each([
  ["0100", "Previous year"],
  ["9999", "Next year"],
])("disables navigation beyond %s", async (year, button) => {
  await annual([], year);
  expect(screen.getByRole("button", { name: button })).toBeDisabled();
});
it("distinguishes unavailable and empty years and retries a create with its original UUID", async () => {
  const { api } = await annual([], "2028", true);
  expect(screen.queryByText("No milestones yet")).toBeNull();
  click("Retry");
  await screen.findByText("0 of 0 done");
  click("Add milestone");
  click("Save");
  await screen.findByText("Enter a title.");
  fill("Title", "Trip");
  api.mockRejectedValueOnce(Error("offline"));
  click("Save");
  await screen.findByText(/Could not save/);
  const original = api.mock.calls.at(-1)?.[0];
  click("Save");
  await screen.findByText("Trip");
  expect(api.mock.calls.filter(([url]) => url === original)).toHaveLength(2);
  expect(screen.getByText("0 of 1 done")).toBeVisible();
});
it("keeps stable order and handles edits, checking, reopening and deletion", async () => {
  const { confirm, records } = await annual([
    { ...goal, id: crypto.randomUUID(), title: "Trip", targetDate: null },
    goal,
  ]);
  expect(screen.getByText("Overdue")).toBeVisible();
  const list = screen.getByRole("main");
  const titles = () => Array.from(list.querySelectorAll("li label"), (label) => label.textContent);
  expect(titles()).toEqual(["Race", "Trip"]);
  fireEvent.click(screen.getByRole("checkbox", { name: "Race" }));
  await screen.findByText("1 of 2 done");
  expect(screen.queryByText("Overdue")).toBeNull();
  expect(titles()).toEqual(["Race", "Trip"]);
  fireEvent.click(screen.getByRole("checkbox", { name: "Race" }));
  await screen.findByText("Overdue");
  click("Edit Race");
  fill("Title", "Trip");
  fill("Notes", "");
  fill("Target date", "");
  click("Save");
  await waitFor(() => expect(screen.getAllByText("Trip")).toHaveLength(2));
  expect(records.get(id)).toMatchObject({ notes: "", targetDate: null });
  const [remove] = screen.getAllByRole("button", { name: "Delete Trip" });
  if (!remove) throw Error("Missing delete button");
  confirm.mockReturnValueOnce(false);
  fireEvent.click(remove);
  expect(records.size).toBe(2);
  fireEvent.click(remove);
  await screen.findByText("0 of 1 done");
});
it.each(["replace", "clear", "undated"])(
  "moves a completed goal and announces the destination (%s)",
  async (mode) => {
    const { records } = await annual([
      { ...goal, done: true, targetDate: mode === "undated" ? null : goal.targetDate },
    ]);
    click("Move Race");
    fill("Destination year", "2029");
    if (mode !== "undated") {
      click("Move milestone");
      await screen.findByText(/Choose a new target/);
      if (mode === "clear") fireEvent.click(screen.getByLabelText("Clear target date"));
      else fill("New target date", "2029-02-28");
    }
    click("Move milestone");
    await screen.findByText("Moved to 2029");
    expect(screen.getByText("Milestones for 2028")).toBeVisible();
    expect(screen.getByText("0 of 0 done")).toBeVisible();
    expect(records.get(id)).toMatchObject({
      targetDate: mode === "replace" ? "2029-02-28" : null,
      done: true,
    });
    click("Next year");
    await screen.findByText("1 of 1 done");
    expect(screen.getByText("Race")).toBeVisible();
  },
);
it("warns before discarding either draft and blocks switching during save", async () => {
  const { confirm, api, router } = await annual();
  const block = vi.spyOn(router.history, "block");
  click("Edit Race");
  fill("Title", "Private");
  confirm.mockReturnValue(false);
  click("Week");
  click("Next year");
  act(() => {
    void router.navigate({ to: "/about" });
  });
  await waitFor(() => expect(confirm).toHaveBeenCalledTimes(3));
  expect(screen.getByDisplayValue("Private")).toBeVisible();
  // Memory history registers the guard without installing a window listener.
  expect(block).toHaveBeenCalledWith(expect.objectContaining({ enableBeforeUnload: true }));
  click("Cancel");
  click("Week");
  await screen.findByText("2026-W53");
  click("Edit Weekly notes");
  click("Year");
  expect(screen.getByLabelText("Weekly notes")).toBeVisible();
  click("Cancel");
  click("Year");
  await screen.findByText("Race");
  api.mockImplementationOnce(() => new Promise(() => {}));
  fireEvent.click(screen.getByRole("checkbox", { name: "Race" }));
  await screen.findByText("Saving…");
  expect(screen.getByRole("button", { name: "Week" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Previous year" })).toBeDisabled();
});
it("allows checking a future goal and editing a past goal", async () => {
  const { records } = await annual([
    { ...goal, year: "2029", targetDate: null },
    { ...goal, id: crypto.randomUUID(), year: "2027", targetDate: null },
  ]);
  click("Next year");
  await screen.findByText("Race");
  fireEvent.click(screen.getByRole("checkbox", { name: "Race" }));
  await screen.findByText("1 of 1 done");
  expect(records.get(id)?.done).toBe(true);
  click("Previous year");
  await screen.findByText("Milestones for 2028");
  click("Previous year");
  await screen.findByText("Milestones for 2027");
  click("Edit Race");
  fill("Title", "Past goal");
  click("Save");
  await screen.findByText("Past goal");
});
it("recovers a failed checkbox without applying it twice", async () => {
  const { api } = await annual();
  api.mockRejectedValueOnce(Error("offline"));
  fireEvent.click(screen.getByRole("checkbox", { name: "Race" }));
  await screen.findByText("Retry");
  expect(screen.getByRole("checkbox", { name: "Race" })).not.toBeChecked();
  click("Retry");
  await screen.findByText("1 of 1 done");
});
it.each([401, 403])("clears a previous year when a read returns %i", async (status) => {
  const { api, client } = await annual();
  api.mockResolvedValueOnce(Response.json({}, { status }));
  click("Next year");
  await screen.findByRole("heading", { name: status === 401 ? "Sign in" : "Access denied" });
  expect(screen.queryByText("Training")).toBeNull();
  expect(client.getQueriesData({ queryKey: ["planner-session", "owner"] })).toHaveLength(0);
});
it.each(["edit", "move", "delete"])(
  "keeps the draft for review after a concurrent %s",
  async (action) => {
    const { api, records } = await annual();
    click("Edit Race");
    fill("Title", "My race");
    if (action === "delete") records.delete(id);
    else
      records.set(id, {
        ...goal,
        title: "Other tab",
        year: action === "move" ? "2029" : goal.year,
        revision: 2,
      });
    api.mockResolvedValueOnce(Response.json({}, { status: 409 }));
    click("Save");
    await screen.findByRole("alert");
    expect(screen.getByDisplayValue("My race")).toBeVisible();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    if (action === "edit") {
      expect(screen.getByRole("alert")).toHaveTextContent("Other tab");
      click("Keep my draft");
      click("Save");
      await screen.findByText("My race");
      expect(records.get(id)?.revision).toBe(3);
    } else expect(screen.getByRole("alert")).toHaveTextContent("no longer in this year");
  },
);
it.each(["replace", "sign out", "leave", "401", "403"])(
  "removes private milestones and ignores late work on %s",
  async (action) => {
    const { api, auth, router, client } = await annual();
    click("Edit Race");
    fill("Title", "Private draft");
    let resolve: ((r: Response) => void) | undefined;
    api.mockImplementationOnce(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    click("Save");
    await waitFor(() => expect(resolve).toBeDefined());
    if (action === "replace") act(() => auth.emit({ ...owner, uid: "other" }));
    else if (action === "leave")
      await act(async () => {
        await router.navigate({ to: "/about" });
      });
    else if (action === "sign out") click("Sign out");
    else await act(async () => resolve?.(Response.json({}, { status: Number(action) })));
    await waitFor(() => expect(screen.queryByDisplayValue("Private draft")).toBeNull());
    await act(async () => resolve?.(Response.json({ revision: 2 })));
    expect(screen.queryByText("Training")).toBeNull();
    expect(client.getQueriesData({ queryKey: ["planner-session", "owner"] })).toHaveLength(0);
  },
);
