import {
  createTemplateSchema,
  occurrenceEditSchema,
  saveTaskSchema,
  scheduleEditSchema,
} from "@repo/schemas/planner";
import type { Plan, Schedule, Task } from "@repo/schemas/planner";
import { saveMilestoneSchema } from "@repo/schemas/milestone";
import type { Milestone } from "@repo/schemas/milestone";
import type { Tag } from "@repo/schemas/tag";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Mock } from "vitest";
import { RouterProvider } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import { weekDates } from "@repo/domain/iso-week";
import { allowOwner, authObserver, owner } from "./auth-harness";
import {
  createTestRouter,
  deferred,
  renderWithQuery,
  searchOption,
  stubFeatureFetch,
  testQueryClient,
} from "./test-utils";

const renderYear = vi.hoisted(() => vi.fn());
vi.mock("@/features/planner/year-panel", async (original) => {
  const { default: Panel } = await original<typeof import("@/features/planner/year-panel")>();
  return {
    default: function YearPresentation(props: ComponentProps<typeof Panel>) {
      renderYear();
      return <Panel {...props} />;
    },
  };
});

vi.mock("@/features/auth/auth-client", () => ({
  observeAuth: vi.fn(),
  signOutOfGoogle: vi.fn(),
  signInWithGoogle: vi.fn(),
}));
vi.mock("@/features/auth/sign-out", () => ({ recordSignOut: vi.fn() }));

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
  tagIds: [],
  tagOverride: false,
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
async function open(initial: Plan = empty, catalog: Tag[] = []) {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-28T12:00:00Z"));
  const auth = authObserver();
  allowOwner();
  const api = vi.fn<typeof fetch>(async (_, options) =>
    Response.json(options?.method === "GET" ? initial : { revision: 2 }),
  );
  // The catalog is read by its own request, so counts on `api` stay counts of planner calls.
  const tags = stubFeatureFetch(
    api,
    vi.fn(async () => Response.json(catalog)),
  );
  const confirm = vi.fn(() => true);
  vi.stubGlobal("confirm", confirm);
  const router = createTestRouter("/planner"),
    client = testQueryClient();
  await router.load();
  renderWithQuery(<RouterProvider router={router} />, client);
  expect(api).not.toHaveBeenCalled();
  act(() => auth.emit(owner));
  await screen.findByText("2026-W53", {}, { timeout: 5000 });
  return { auth, api, confirm, router, client, tags };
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
        tags: [],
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

const tag = (n: number, name: string): Tag => ({
  id: `550e8400-e29b-41d4-a716-44665544000${n}`,
  name,
  color: `#12345${n}`,
});
const work = tag(0, "work"),
  learning = tag(1, "learning"),
  personal = tag(2, "personal");
const catalog = [work, learning, personal];
const template = (tid: string, tagIds: string[], title = "Review"): Schedule => ({
  id: tid,
  revision: 1,
  weekday: 3,
  start: date,
  stop: null,
  titles: [{ title, date }],
  tags: [{ date, tagIds }],
});
const occurrence = (tid: string, tagIds: string[], extra: Partial<Task> = {}): Task => ({
  ...task,
  id: tid + "_" + date,
  title: "Review",
  templateId: tid,
  templateRevision: 1,
  tagIds,
  ...extra,
});
/** The list item that shows one task, found by its title. */
function rowOf(title: string) {
  const row = screen.getByText(title, { selector: "span" }).closest("li");
  if (!row) throw Error("Missing row " + title);
  return row;
}
/** Waits for the catalog and chooses a tag in the open editor. */
async function choose(selected: Tag) {
  await searchOption(await screen.findByLabelText("Add a tag"), selected.name);
}
const rejected = {
  error: "A selected tag is no longer in your catalog. Refresh your tags and review the selection.",
  field: "tagIds",
};

it("shows each date's tags and whether they are that date's own", async () => {
  const one = crypto.randomUUID(),
    two = crypto.randomUUID(),
    three = crypto.randomUUID(),
    four = crypto.randomUUID();
  const plan: Plan = {
    ...empty,
    tasks: [
      { ...task, tagIds: [work.id] },
      occurrence(one, [work.id]),
      occurrence(two, [work.id], { title: "Plan", tagOverride: true }),
      occurrence(three, [work.id], { title: "Gone", skipped: true, tagOverride: true }),
      occurrence(four, [work.id], { title: "Done", done: true }),
    ],
    templates: [one, two, three, four].map((tid) => template(tid, [work.id])),
  };
  await open(plan, catalog);
  expect(await within(rowOf("Read")).findByRole("list", { name: "Tags" })).toHaveTextContent(
    "work",
  );
  expect(within(rowOf("Read")).queryByText(/tags|only/)).toBeNull();
  // The same effective set is told apart by whether it follows the template.
  expect(within(rowOf("Review")).getByText("weekly tags")).toBeVisible();
  expect(within(rowOf("Plan")).getByText("this date only")).toBeVisible();
  // A skipped date still shows its tags.
  expect(within(rowOf("Gone")).getByRole("list", { name: "Tags" })).toHaveTextContent("work");
  expect(screen.getByRole("button", { name: "Tags once Review" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Use template tags for Plan" })).toBeVisible();
  // Skipped and completed dates offer no assignment edit.
  for (const name of ["Tags once Gone", "Tags once Done", "Use template tags for Gone"])
    expect(screen.queryByRole("button", { name })).toBeNull();
});

it("changes the tags of one date without renaming it, after a reopen or a restore", async () => {
  const tid = crypto.randomUUID();
  const row = occurrence(tid, [work.id], { done: true });
  const plan: Plan = { ...empty, tasks: [row], templates: [template(tid, [work.id])] };
  const { api, confirm } = await open(plan, catalog);
  const sent = () =>
    api.mock.calls
      .filter(([url, o]) => String(url).includes("/occurrences/") && o?.method === "PUT")
      .map(([, o]) => occurrenceEditSchema.parse(JSON.parse(String(o?.body))));
  expect(screen.queryByRole("button", { name: "Tags once Review" })).toBeNull();
  // Each change to the row is the state the API returns once that write has saved.
  row.done = false;
  row.revision = 2;
  fireEvent.click(screen.getByRole("checkbox"));
  await screen.findByRole("button", { name: "Tags once Review" });
  row.skipped = true;
  row.revision = 3;
  click("Skip");
  await screen.findByText("Skipped");
  expect(screen.queryByRole("button", { name: "Tags once Review" })).toBeNull();
  row.skipped = false;
  row.revision = 4;
  click("Restore");
  await screen.findByRole("button", { name: "Tags once Review" });

  click("Tags once Review");
  await screen.findByRole("button", { name: "Remove work" });
  await choose(learning);
  // An open tag draft warns before the week changes.
  confirm.mockReturnValueOnce(false);
  click("Next week");
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Remove learning" })).toBeVisible();
  row.tagOverride = true;
  row.revision = 5;
  click("Save");
  const reset = await screen.findByRole("button", { name: "Use template tags for Review" });
  row.tagOverride = false;
  row.revision = 6;
  fireEvent.click(reset);
  expect(await screen.findByText(/follow the template's tags again/)).toBeVisible();
  expect(screen.queryByLabelText("Add a tag")).toBeNull();
  click("Save");
  await waitFor(() =>
    expect(sent()).toEqual([
      { revision: 1, templateRevision: 1, action: "complete", done: false },
      { revision: 2, templateRevision: 1, action: "skip", skipped: true },
      { revision: 3, templateRevision: 1, action: "skip", skipped: false },
      { revision: 4, templateRevision: 1, action: "setTags", tagIds: [work.id, learning.id] },
      { revision: 5, templateRevision: 1, action: "resetTags" },
    ]),
  );
});

it("keeps a one-off's tags on toggles and moves and sends them only when edited", async () => {
  const plan: Plan = { ...empty, tasks: [{ ...task, tagIds: [work.id] }] };
  const { api } = await open(plan, catalog);
  const sent = () =>
    api.mock.calls
      .filter(([url, o]) => String(url).includes("/tasks/") && o?.method === "PUT")
      .map(([, o]) => saveTaskSchema.parse(JSON.parse(String(o?.body))));
  const saved = { title: "Read", date, done: false, revision: 1 };
  fireEvent.click(screen.getByRole("checkbox"));
  await waitFor(() => expect(sent()).toEqual([{ ...saved, done: true }]));
  click("Edit Read");
  await screen.findByRole("button", { name: "Remove work" });
  fill("Date", "2027-01-05");
  click("Save");
  await waitFor(() => expect(sent()).toHaveLength(2));
  expect(sent()[1]).toEqual({ ...saved, date: "2027-01-05" });
  click("Edit Read");
  fireEvent.click(await screen.findByRole("button", { name: "Remove work" }));
  click("Save");
  await waitFor(() => expect(sent()).toHaveLength(3));
  expect(sent()[2]).toEqual({ ...saved, tagIds: [] });
  // Cancel leaves the saved selection alone.
  click("Edit Read");
  fireEvent.click(await screen.findByRole("button", { name: "Remove work" }));
  click("Cancel");
  expect(sent()).toHaveLength(3);
});

it("sets template tags at creation and from a covered date, refreshing every week", async () => {
  const schedule: Schedule = {
    ...template(id, [work.id]),
    tags: [
      { date, tagIds: [work.id] },
      { date: "2027-01-06", tagIds: [] },
    ],
  };
  const { api } = await open({ ...empty, templates: [schedule] }, catalog);
  const calls = (method: string) =>
    api.mock.calls.filter(
      ([url, o]) => String(url).includes("/templates/") && o?.method === method,
    );
  const reads = () =>
    api.mock.calls.filter(([url]) => String(url).includes("/planner/week")).length;
  // Management shows each dated change by its current names.
  expect(await screen.findByText("Tags from " + date)).toBeVisible();
  expect(screen.getByText("Tags from 2027-01-06")).toBeVisible();
  expect(screen.getByText("None")).toBeVisible();
  expect(screen.getAllByRole("list", { name: "Tags" })).toHaveLength(1);

  click("+ New template");
  fill("Title", "Write");
  fill("First date", date);
  await choose(learning);
  click("Save");
  await waitFor(() => expect(calls("PUT")).toHaveLength(1));
  expect(createTemplateSchema.parse(JSON.parse(String(calls("PUT")[0]?.[1]?.body)))).toEqual({
    revision: 0,
    weekday: 3,
    start: date,
    title: "Write",
    tagIds: [learning.id],
  });
  // Creating a template is a schedule change, so the week is read again.
  await waitFor(() => expect(reads()).toBe(2));

  // A change starts from the tags in effect on the next covered date.
  click("Change tags");
  expect(screen.getByLabelText("Effective date")).toHaveValue(date);
  await screen.findByRole("button", { name: "Remove work" });
  await choose(personal);
  click("Save");
  await waitFor(() => expect(calls("PATCH")).toHaveLength(1));
  expect(scheduleEditSchema.parse(JSON.parse(String(calls("PATCH")[0]?.[1]?.body)))).toEqual({
    revision: 1,
    date,
    action: "setTags",
    tagIds: [work.id, personal.id],
  });
  await waitFor(() => expect(reads()).toBe(3));
});

it("keeps a draft for review when its tag was deleted, after refreshing the catalog", async () => {
  const plan: Plan = { ...empty, tasks: [{ ...task, tagIds: [work.id] }] };
  const { api, tags } = await open(plan, catalog);
  const sent = () =>
    api.mock.calls.filter(([url, o]) => String(url).includes("/tasks/") && o?.method === "PUT");
  click("Edit Read");
  await screen.findByRole("button", { name: "Remove work" });
  fill("Title", "Read later");
  // Another tab deleted the tag, so the API rejects the whole save.
  tags.mockResolvedValueOnce(Response.json(catalog.filter((t) => t.id !== work.id)));
  api.mockResolvedValueOnce(Response.json(rejected, { status: 400 }));
  click("Save");
  expect(await screen.findByRole("alert")).toHaveTextContent(rejected.error);
  expect(await screen.findByRole("button", { name: "Remove unavailable tag" })).toBeVisible();
  expect(screen.getByText(/1 selected tag is no longer in your catalog/)).toBeVisible();
  expect(screen.getByLabelText("Title")).toHaveValue("Read later");
  expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  expect(tags).toHaveBeenCalledTimes(2);
  // Nothing is sent again until the owner has reviewed the selection.
  expect(sent()).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Remove unavailable tag" }));
  click("Save");
  await waitFor(() => expect(sent()).toHaveLength(2));
  expect(saveTaskSchema.parse(JSON.parse(String(sent()[1]?.[1]?.body)))).toEqual({
    title: "Read later",
    date,
    done: false,
    revision: 1,
    tagIds: [],
  });
});

it("compares a single-date tag draft with the latest saved tags after a conflict", async () => {
  const tid = crypto.randomUUID();
  const row = occurrence(tid, [work.id]);
  const plan: Plan = { ...empty, tasks: [row], templates: [template(tid, [work.id])] };
  const { api } = await open(plan, catalog);
  click("Tags once Review");
  await choose(learning);
  // Another save changed the template meanwhile.
  const schedule = plan.templates[0];
  if (!schedule) throw Error("Missing template");
  schedule.revision = 2;
  schedule.tags = [{ date, tagIds: [personal.id] }];
  row.templateRevision = 2;
  row.revision = 2;
  row.tagIds = [personal.id];
  row.tagOverride = true;
  api.mockResolvedValueOnce(Response.json({}, { status: 409 }));
  click("Save");
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent(
    "The plan changed. Review the latest saved value before continuing.",
  );
  expect(alert).toHaveTextContent("Review, " + date + ", Open");
  expect(await within(alert).findByRole("list", { name: "Tags" })).toHaveTextContent("personal");
  expect(alert).toHaveTextContent("this date only");
  // The draft is kept for review and cannot overwrite the newer state.
  expect(screen.getByRole("button", { name: "Remove learning" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
});

it.each([401, 403])("drops a tag draft and its private labels on %s", async (status) => {
  const plan: Plan = { ...empty, tasks: [{ ...task, tagIds: [work.id] }] };
  const { api, client } = await open(plan, catalog);
  click("Edit Read");
  await screen.findByRole("button", { name: "Remove work" });
  await choose(learning);
  api.mockResolvedValueOnce(Response.json({}, { status }));
  click("Save");
  await waitFor(() => expect(screen.queryByText("Read")).toBeNull());
  expect(screen.queryByText("work")).toBeNull();
  expect(screen.queryByText("learning")).toBeNull();
  expect(screen.queryByLabelText("Title")).toBeNull();
  expect(client.getQueriesData({ queryKey: ["planner-session", "owner"] })).toHaveLength(0);
});

const goal: Milestone = {
  id,
  year: "2028",
  title: "Race",
  notes: "Training",
  targetDate: "2028-02-29",
  revision: 1,
  done: false,
  tagIds: [],
};
async function annual(
  items: Milestone[] = [goal],
  current = "2028",
  failure = false,
  tagsForYear: Tag[] = [],
) {
  const harness = await open(empty, tagsForYear);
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
    // As the API does: an omitted selection keeps the one that was saved before.
    const confirmed = records.get(key);
    records.set(key, {
      ...confirmed,
      ...value,
      id: key,
      revision,
      tagIds: value.tagIds ?? confirmed?.tagIds ?? [],
    });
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

it("reads Year while its presentation is pending and keeps Week accessible", async () => {
  const { api } = await open();
  const next = {
    ...empty,
    monday: "2027-01-04",
    label: "2027-W01",
    dates: weekDates("2027-01-04"),
  };
  api.mockResolvedValueOnce(Response.json(next));
  click("Next week");
  await screen.findByText("2027-W01");
  expect(renderYear).not.toHaveBeenCalled();
  const download = deferred<void>();
  const read = deferred<Response>();
  renderYear.mockImplementation(() => {
    throw download.promise;
  });
  api.mockImplementationOnce(() => read.promise);
  click("Year");
  expect(await screen.findByText("Loading Year view…")).toHaveAttribute("role", "status");
  expect(screen.getByRole("button", { name: "Year" })).toHaveFocus();
  await waitFor(() => expect(api.mock.lastCall?.[0]).toBe("/api/planner/milestones"));
  const signal = api.mock.lastCall?.[1]?.signal;
  click("Week");
  await screen.findByText("2027-W01");
  expect(screen.getByRole("button", { name: "Week" })).toHaveFocus();
  expect(signal?.aborted).toBe(true);

  vi.spyOn(console, "error").mockImplementation(() => undefined);
  renderYear.mockImplementation(() => {
    throw new Error("Year download failed");
  });
  await act(async () => {
    download.resolve();
    read.resolve(
      Response.json({ year: "2028", today: "2028-03-01", timeZone: "UTC", milestones: [goal] }),
    );
  });
  click("Year");
  expect(await screen.findByText("Could not load the Year view.")).toHaveAttribute("role", "alert");
  click("Week");
  expect(await screen.findByText("2027-W01")).toBeVisible();
});

it("ignores a cold Year load that completes after the session ends", async () => {
  const { api, auth, client } = await open();
  const download = deferred<void>();
  const read = deferred<Response>();
  renderYear.mockImplementation(() => {
    throw download.promise;
  });
  api.mockImplementationOnce(() => read.promise);
  click("Year");
  await screen.findByText("Loading Year view…");
  await waitFor(() => expect(api.mock.lastCall?.[0]).toBe("/api/planner/milestones"));
  const signal = api.mock.lastCall?.[1]?.signal;
  act(() => auth.emit(null));
  await screen.findByRole("heading", { name: "Sign in" });
  renderYear.mockReset();
  await act(async () => {
    download.resolve();
    read.resolve(
      Response.json({ year: "2028", today: "2028-03-01", timeZone: "UTC", milestones: [goal] }),
    );
  });
  expect(signal?.aborted).toBe(true);
  expect(screen.queryByText("Race")).toBeNull();
  expect(screen.queryByText("Loading Year view…")).toBeNull();
  expect(client.getQueriesData({ queryKey: ["planner-session", "owner"] })).toHaveLength(0);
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

/** Every milestone save the page sent, in order, as the API would read it. */
const saves = (api: Mock<typeof fetch>) =>
  api.mock.calls
    .filter(([, options]) => options?.method === "PUT")
    .map(([, options]) => saveMilestoneSchema.parse(JSON.parse(String(options?.body))));
const labels = () => screen.getByRole("list", { name: "Tags" });

it("shows milestone tags and keeps them on toggles and moves, sending them only when edited", async () => {
  const trip = { ...goal, targetDate: null, tagIds: [work.id] };
  const { api, records } = await annual([trip], "2028", false, catalog);
  expect(await screen.findByRole("list", { name: "Tags" })).toHaveTextContent("work");

  // A toggle leaves the tags out and the confirmed cache keeps them.
  fireEvent.click(screen.getByRole("checkbox", { name: "Race" }));
  await screen.findByText("1 of 1 done");
  expect(saves(api)).toEqual([
    {
      year: "2028",
      title: "Race",
      notes: "Training",
      targetDate: null,
      done: true,
      revision: 1,
    },
  ]);
  expect(labels()).toHaveTextContent("work");

  // So does a move, to both years that are refreshed.
  click("Move Race");
  fill("Destination year", "2029");
  click("Move milestone");
  await screen.findByText("Moved to 2029");
  expect(saves(api)[1]).toMatchObject({ year: "2029", done: true, revision: 2 });
  expect(saves(api)[1]).not.toHaveProperty("tagIds");
  expect(records.get(id)).toMatchObject({ year: "2029", tagIds: [work.id], done: true });
  click("Next year");
  await screen.findByText("1 of 1 done");
  expect(await screen.findByRole("list", { name: "Tags" })).toHaveTextContent("work");

  // An edit that does not touch the selection omits it; removing the tag clears it.
  click("Edit Race");
  await screen.findByRole("button", { name: "Remove work" });
  fill("Notes", "More");
  click("Save");
  await waitFor(() => expect(saves(api)).toHaveLength(3));
  expect(saves(api)[2]).toMatchObject({ notes: "More" });
  expect(saves(api)[2]).not.toHaveProperty("tagIds");
  expect(labels()).toHaveTextContent("work");
  click("Edit Race");
  fireEvent.click(await screen.findByRole("button", { name: "Remove work" }));
  click("Save");
  await waitFor(() => expect(saves(api)).toHaveLength(4));
  expect(saves(api)[3]).toMatchObject({ tagIds: [] });
  await waitFor(() => expect(screen.queryByRole("list", { name: "Tags" })).toBeNull());

  // A new milestone can start with tags.
  click("Add milestone");
  fill("Title", "Trip");
  await choose(learning);
  click("Save");
  await screen.findByText("Trip");
  expect(saves(api)[4]).toMatchObject({ title: "Trip", revision: 0, tagIds: [learning.id] });
});

it("keeps confirmed tags when reopening succeeds but refreshing the year fails", async () => {
  const { api, records } = await annual(
    [
      { ...goal, done: true, tagIds: [work.id] },
      { ...goal, id: crypto.randomUUID(), title: "Trip", targetDate: null },
    ],
    "2028",
    false,
    catalog,
  );
  await screen.findByRole("list", { name: "Tags" });
  const forward = api.getMockImplementation();
  if (!forward) throw Error("Missing milestone handler");
  api.mockImplementationOnce(forward).mockRejectedValueOnce(Error("offline"));

  fireEvent.click(screen.getByRole("checkbox", { name: "Race" }));
  await screen.findByText(/Could not refresh this year/);
  expect(screen.getByText("0 of 2 done")).toBeVisible();
  expect(screen.getByText("Overdue")).toBeVisible();
  expect(screen.getByRole("list", { name: "Tags" })).toHaveTextContent("work");
  expect(
    screen.getAllByRole("checkbox").map((control) => control.parentElement?.textContent),
  ).toEqual(["Race", "Trip"]);
  expect(saves(api)).toHaveLength(1);
  expect(saves(api)[0]).not.toHaveProperty("tagIds");

  click("Retry");
  await waitFor(() => expect(screen.queryByText(/Could not refresh this year/)).toBeNull());
  expect(saves(api)).toHaveLength(1);
  expect(records.get(id)).toMatchObject({
    done: false,
    tagIds: [work.id],
    targetDate: goal.targetDate,
  });
});

it("keeps a milestone draft for review when its tag was deleted, after refreshing the catalog", async () => {
  const { api, tags } = await annual([{ ...goal, tagIds: [work.id] }], "2028", false, catalog);
  click("Edit Race");
  await screen.findByRole("button", { name: "Remove work" });
  fill("Title", "My race");
  await choose(learning);
  tags.mockResolvedValueOnce(Response.json(catalog.filter((t) => t.id !== work.id)));
  api.mockResolvedValueOnce(Response.json(rejected, { status: 400 }));
  click("Save");
  expect(await screen.findByRole("alert")).toHaveTextContent(rejected.error);
  expect(await screen.findByRole("button", { name: "Remove unavailable tag" })).toBeVisible();
  expect(screen.getByLabelText("Title")).toHaveValue("My race");
  expect(screen.getByRole("button", { name: "Remove learning" })).toBeVisible();
  expect(saves(api)).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Remove unavailable tag" }));
  click("Save");
  await screen.findByText("My race");
  expect(saves(api)[1]).toMatchObject({ title: "My race", tagIds: [learning.id] });
});

it("compares a tag draft with the latest saved tags after a competing edit", async () => {
  const { api, records } = await annual([{ ...goal, tagIds: [work.id] }], "2028", false, catalog);
  click("Edit Race");
  await screen.findByRole("button", { name: "Remove work" });
  await choose(learning);
  records.set(id, { ...goal, notes: "Other tab", tagIds: [personal.id], revision: 2 });
  api.mockResolvedValueOnce(Response.json({}, { status: 409 }));
  click("Save");
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Another save changed this milestone.");
  expect(await within(alert).findByRole("list", { name: "Tags" })).toHaveTextContent("personal");
  expect(screen.getByRole("button", { name: "Remove learning" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  click("Keep my draft");
  click("Save");
  await screen.findByText("Race");
  expect(records.get(id)).toMatchObject({
    notes: "Training",
    tagIds: [work.id, learning.id],
    revision: 3,
  });
});
