import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { RouterProvider } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { Mock } from "vitest";
import { readSignOutAt } from "../../api/src/auth/owner-session-store";
import { createHabitRepository } from "../../api/src/habits/habit-repository";
import { createHabitRoutes } from "../../api/src/habits/habit-routes";
import { createPlannerRoutes } from "../../api/src/planner/planner-routes";
import { createTagRepository } from "../../api/src/tags/tag-repository";
import { createTagRoutes } from "../../api/src/tags/tag-routes";
import { memoryFirestore } from "../../api/tests/memory-firestore";
import { tagListSchema } from "@repo/schemas/tag";
import { AuthAccessError, verifySession } from "@/features/auth/session-query";
import { allowOwner, authObserver, owner } from "./auth-harness";
import {
  createTestRouter,
  deferred,
  renderWithQuery,
  searchOption,
  testQueryClient,
} from "./test-utils";

const renderPickerFields = vi.hoisted(() => vi.fn());
vi.mock("@/features/tags/tag-picker-fields", async (original) => {
  const { default: Fields } = await original<typeof import("@/features/tags/tag-picker-fields")>();
  return {
    default: function PickerFields(props: ComponentProps<typeof Fields>) {
      renderPickerFields();
      return <Fields {...props} />;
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

const today = "2026-12-07";
const clock = () => new Date("2026-12-06T20:00:00Z");
const taskId = "550e8400-e29b-41d4-a716-446655440030";
const milestoneId = "550e8400-e29b-41d4-a716-446655440040";
/** The web session's token is a stand-in, so every request is the allowlisted owner. */
const asOwner = async () => ({ sub: owner.uid, auth_time: 0 });

/** The real tag, habit and planner routes over one in-memory Firestore. */
function backend() {
  const memory = memoryFirestore();
  const readSession = (_env: unknown, uid: string) => readSignOutAt(memory.db, uid);
  const env = {
    FIREBASE_PROJECT_ID: "demo-addat",
    ALLOWED_FIREBASE_UID: owner.uid,
    OWNER_TIME_ZONE: "Asia/Kolkata",
  };
  const habits = createHabitRoutes(
    asOwner,
    async (_env, uid) => createHabitRepository(memory.db, uid),
    clock,
    readSession,
  );
  const tags = createTagRoutes(
    asOwner,
    async (_env, uid) => createTagRepository(memory.db, uid),
    readSession,
  );
  const planner = createPlannerRoutes(asOwner, async () => memory.db, clock, readSession);
  const handle = vi.fn<typeof fetch>(async (input, init) => {
    const path = String(input).replace(/^\/api/, "");
    const routes = path.startsWith("/tags") ? tags : path.startsWith("/planner") ? planner : habits;
    return routes.request(path, init, env);
  });
  return { ...memory, handle };
}

/** One request straight to the API, as a request from another tab would be. */
async function call(api: Mock<typeof fetch>, path: string, method: string, body?: unknown) {
  const response = await api("/api" + path, {
    method,
    headers: { Authorization: "Bearer token", "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error(method + " " + path + " returned " + response.status);
  return response.status === 204 ? undefined : response.json();
}

/** A habit, a dated task and a milestone that all use the catalog's starter "work" tag. */
async function seeded() {
  const memory = backend();
  const catalog = tagListSchema.parse(await call(memory.handle, "/tags", "GET"));
  const work = catalog.find((tag) => tag.name === "work");
  if (!work) throw new Error("Missing starter tag");
  const tagIds = catalog.map((tag) => tag.id);
  await call(memory.handle, "/habits", "POST", {
    name: "Walk",
    type: "boolean",
    tagIds,
  });
  await call(memory.handle, "/planner/tasks/" + taskId, "PUT", {
    revision: 0,
    title: "Read",
    date: today,
    done: false,
    tagIds,
  });
  await call(memory.handle, "/planner/milestones/" + milestoneId, "PUT", {
    year: "2026",
    title: "Race",
    notes: "",
    targetDate: null,
    done: false,
    revision: 0,
    tagIds,
  });
  return { ...memory, work };
}

async function open(api: Mock<typeof fetch>, path: "/tags" | "/habits" | "/planner") {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-07T03:00:00Z"));
  const auth = authObserver();
  allowOwner();
  vi.stubGlobal("fetch", api);
  const router = createTestRouter(path);
  const client = testQueryClient();
  await router.load();
  renderWithQuery(<RouterProvider router={router} />, client);
  act(() => auth.emit(owner));
  return { auth, router, client };
}

const labels = () => screen.getByRole("list", { name: "Tags" });
/** The real router and API are slow while every test file runs at once, so waits are generous. */
const slow = { timeout: 10000 };
const testTime = 30000;
const findButton = (name: string | RegExp) => screen.findByRole("button", { name }, slow);
const findText = (text: string | RegExp) => screen.findByText(text, {}, slow);
const eventually = (check: () => void) => waitFor(check, slow);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it(
  "shares a cold Week catalog read between saved labels and the editor",
  async () => {
    const { handle, work } = await seeded();
    const catalog = deferred<void>();
    const api = vi.fn<typeof fetch>(async (input, init) => {
      if (String(input) === "/api/tags") await catalog.promise;
      return handle(input, init);
    });
    await open(api, "/planner");
    const edit = await findButton("Edit Read");
    await eventually(() =>
      expect(api.mock.calls.filter(([url]) => url === "/api/tags")).toHaveLength(1),
    );
    expect(renderPickerFields).not.toHaveBeenCalled();
    expect(screen.queryByRole("combobox", { name: "Add a tag" })).toBeNull();
    fireEvent.click(edit);
    await findText("Loading tags…");
    await act(async () => catalog.resolve());
    expect(await findButton(`Remove ${work.name}`)).toBeVisible();
    expect(labels()).toHaveTextContent(work.name);
    expect(api.mock.calls.filter(([url]) => url === "/api/tags")).toHaveLength(1);
  },
  testTime,
);

it(
  "keeps the Week task draft and existing tags when the picker code is unavailable",
  async () => {
    const { handle, work } = await seeded();
    const download = deferred<void>();
    renderPickerFields.mockImplementation(() => {
      throw download.promise;
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await open(handle, "/planner");
    fireEvent.click(await findButton("Edit Read"));
    expect(await findText("Loading tag picker…")).toHaveAttribute("role", "status");
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Cancel this draft" } });
    renderPickerFields.mockImplementation(() => {
      throw new Error("Picker download failed");
    });
    await act(async () => download.resolve());
    expect(await findText("Could not load the tag picker.")).toHaveAttribute("role", "alert");
    expect(screen.getByLabelText("Title")).toHaveValue("Cancel this draft");
    fireEvent.click(await findButton("Cancel"));
    fireEvent.click(await findButton("Edit Read"));
    await findText("Could not load the tag picker.");
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Read another book" } });
    fireEvent.click(await findButton("Save"));
    await findButton("Edit Read another book");
    expect(labels()).toHaveTextContent(work.name);
    const update = handle.mock.calls.find(
      ([url, init]) =>
        url === `/api/planner/tasks/${taskId}` && String(init?.body).includes("Read another book"),
    );
    expect(update?.[1]?.body).not.toContain("tagIds");
    expect(update).toBeDefined();
  },
  testTime,
);

it(
  "follows one tag across Habits, Week and Year as it is renamed, recolored and deleted",
  async () => {
    const { handle } = await seeded();
    const { router } = await open(handle, "/tags");
    const go = async (to: "/tags" | "/habits" | "/planner") => {
      await act(async () => {
        await router.navigate({ to });
      });
    };

    // Populate the private caches before changing the shared catalog.
    await go("/habits");
    await screen.findByRole("list", { name: "Tags" }, slow);
    await go("/planner");
    await screen.findByRole("list", { name: "Tags" }, slow);
    fireEvent.click(await findButton("Year"));
    await screen.findByRole("list", { name: "Tags" }, slow);
    await go("/tags");

    // Rename and recolor on Tags.
    fireEvent.click(await findButton("Edit work"));
    const form = within(screen.getByRole("region", { name: "Edit work" }));
    fireEvent.change(form.getByLabelText("Name"), { target: { value: "Job" } });
    fireEvent.change(form.getByLabelText("Hex color"), { target: { value: "#0a0b0c" } });
    fireEvent.click(form.getByRole("button", { name: "Save changes" }));
    await findButton("Edit Job");
    expect(screen.getByText("#0A0B0C")).toBeVisible();

    // Every page shows the new name and color from the one catalog, without new assignments.
    await go("/habits");
    const habit = within(await screen.findByRole("region", { name: "Walk" }, slow));
    const habitTags = await habit.findByRole("list", { name: "Tags" });
    expect(habitTags).toHaveTextContent("Job");
    expect(within(habitTags).getByText("Job").previousElementSibling).toHaveStyle({
      backgroundColor: "rgb(10, 11, 12)",
    });
    await go("/planner");
    fireEvent.click(await findButton("Edit Read"));
    await findButton("Remove Job");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(labels()).toHaveTextContent("Job");
    fireEvent.click(screen.getByRole("button", { name: "Year" }));
    await findText("Milestones for 2026");
    expect(labels()).toHaveTextContent("Job");

    // A confirmed deletion removes the label from every page and keeps the items.
    await go("/tags");
    fireEvent.click(await findButton("Delete Job"));
    fireEvent.click(await findButton("Delete tag"));
    await eventually(() => expect(screen.queryByRole("button", { name: "Delete Job" })).toBeNull());
    await go("/planner");
    await findText("Read");
    expect(within(labels()).getAllByRole("listitem")).toHaveLength(4);
    expect(labels()).not.toHaveTextContent("Job");
    fireEvent.click(screen.getByRole("button", { name: "Year" }));
    await findText("Race");
    expect(labels()).not.toHaveTextContent("Job");
    await go("/habits");
    await screen.findByRole("region", { name: "Walk" }, slow);
    expect(labels()).not.toHaveTextContent("Job");

    // A tag created later with the same name is another tag. Nothing picks it up by name,
    // though the free slot can be used again by choosing it.
    await go("/tags");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Job" } });
    fireEvent.click(screen.getByRole("button", { name: "Add tag" }));
    await findButton("Edit Job");
    await go("/planner");
    fireEvent.click(await findButton("Edit Read"));
    const picker = await screen.findByLabelText("Add a tag", {}, slow);
    expect(screen.getAllByRole("button", { name: /^Remove / })).toHaveLength(4);
    expect(labels()).not.toHaveTextContent("Job");
    await searchOption(picker, "Job");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await eventually(() => expect(labels()).toHaveTextContent("Job"));
    expect(within(labels()).getAllByRole("listitem")).toHaveLength(5);
    fireEvent.click(await findButton("Year"));
    await findText("Race");
    expect(labels()).not.toHaveTextContent("Job");
  },
  testTime,
);

it(
  "marks a draft's tag unavailable once another tab deletes it, and forgets the draft when access ends",
  async () => {
    const { handle, work, db } = await seeded();
    const { client, auth } = await open(handle, "/planner");
    fireEvent.click(await findButton("Edit Read"));
    await findButton("Remove work");

    // Another tab deletes the tag. This tab learns of it the next time it reads the catalog.
    await createTagRepository(db, owner.uid).remove(work.id);
    await act(async () => {
      await client.refetchQueries({ predicate: (query) => query.queryKey.includes("tags") });
    });
    expect(await findButton("Remove unavailable tag")).toBeVisible();
    expect(screen.getByText(/1 selected tag is no longer in your catalog/)).toBeVisible();
    expect(labels()).not.toHaveTextContent("work");

    // Ending access drops the draft, its selection and every private label. The cache is
    // empty too, so a late answer from the old session has nowhere to return to.
    act(() => auth.emit(null));
    await findButton("Sign in with Google");
    expect(screen.queryByLabelText("Title")).toBeNull();
    expect(screen.queryByText("Remove unavailable tag")).toBeNull();
    expect(screen.queryByText("Read")).toBeNull();
    expect(client.getQueriesData({ queryKey: ["planner-session", "owner"] })).toHaveLength(0);
  },
  testTime,
);

it.each([401, 403])(
  "ends access when a catalog refresh is answered with %s",
  async (status) => {
    const { handle } = await seeded();
    const { client } = await open(handle, "/planner");
    fireEvent.click(await findButton("Edit Read"));
    await findButton("Remove work");
    const forward = handle.getMockImplementation();
    if (!forward) throw new Error("Missing handler");
    handle.mockImplementationOnce(async (input, init) =>
      String(input).includes("/api/tags") ? Response.json({}, { status }) : forward(input, init),
    );
    await act(async () => {
      await client.refetchQueries({ predicate: (query) => query.queryKey.includes("tags") });
    });
    await screen.findByRole(
      "heading",
      { name: status === 401 ? "Sign in" : "Access denied" },
      slow,
    );
    expect(screen.queryByLabelText("Title")).toBeNull();
    expect(screen.queryByText("work")).toBeNull();
    expect(screen.queryByText("Read")).toBeNull();
    expect(client.getQueriesData({ queryKey: ["planner-session", "owner"] })).toHaveLength(0);
  },
  testTime,
);

it.each(["sign-out", "account replacement"])(
  "drops tag drafts and ignores a late catalog refresh after %s",
  async (action) => {
    const { handle, work } = await seeded();
    const { auth, client } = await open(handle, "/planner");
    fireEvent.click(await findButton("Edit Read"));
    await findButton("Remove work");
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Private draft" } });
    let finish: ((response: Response) => void) | undefined;
    handle.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const reading = client.refetchQueries({
      predicate: (query) => query.queryKey.includes("tags"),
    });
    await eventually(() => expect(finish).toBeDefined());
    const oldSignal = handle.mock.calls.at(-1)?.[1]?.signal;
    if (action === "account replacement") {
      vi.mocked(verifySession).mockRejectedValueOnce(new AuthAccessError(403));
      act(() => auth.emit({ ...owner, uid: "other" }));
      await screen.findByRole("heading", { name: "Access denied" }, slow);
    } else {
      act(() => auth.emit(null));
      await findButton("Sign in with Google");
    }
    expect(oldSignal?.aborted).toBe(true);
    await act(async () => {
      finish?.(Response.json([{ ...work, name: "Late private label" }]));
      await reading;
    });
    expect(screen.queryByDisplayValue("Private draft")).toBeNull();
    expect(screen.queryByText("Late private label")).toBeNull();
    expect(screen.queryByRole("list", { name: "Tags" })).toBeNull();
    expect(client.getQueriesData({ queryKey: ["planner-session", "owner"] })).toHaveLength(0);
  },
  testTime,
);
