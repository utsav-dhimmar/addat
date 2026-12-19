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
