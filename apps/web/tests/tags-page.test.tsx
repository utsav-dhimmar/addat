import { RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signOutOfGoogle } from "@/features/auth/auth-client";
import { AuthAccessError, verifySession } from "@/features/auth/session-query";
import { allowOwner, authObserver, owner } from "./auth-harness";
import { createTestRouter, renderWithQuery, testQueryClient } from "./test-utils";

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

const sample = { id: "550e8400-e29b-41d4-a716-446655440000", name: "work", color: "#123456" };
let auth: ReturnType<typeof authObserver>;
const fetchTags = vi.fn<typeof fetch>();

function pendingResponse() {
  let resolve: ((response: Response) => void) | undefined;
  const promise = new Promise<Response>((complete) => {
    resolve = complete;
  });
  if (!resolve) throw new Error("Promise executor did not run");
  return { promise, resolve };
}

beforeEach(() => {
  auth = authObserver();
  allowOwner();
  fetchTags.mockReset();
  vi.stubGlobal("fetch", fetchTags);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function openTags() {
  const router = createTestRouter("/tags");
  const client = testQueryClient();
  await router.load();
  renderWithQuery(<RouterProvider router={router} />, client);
  await screen.findByText(/checking your session/i);
  return client;
}

describe("Tags view", () => {
  it.each(["read", "save", "delete"])(
    "ends access on a rejected %s and forgets drafts",
    async (operation) => {
      fetchTags
        .mockResolvedValueOnce(Response.json([sample]))
        .mockResolvedValueOnce(new Response(null, { status: operation === "save" ? 401 : 403 }))
        .mockResolvedValueOnce(Response.json([sample]));
      const client = await openTags();
      act(() => auth.emit(owner));
      fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Draft" } });
      if (operation === "read")
        await act(async () =>
          client.refetchQueries({ predicate: (q) => q.queryKey.includes("tags") }),
        );
      else if (operation === "save")
        fireEvent.click(screen.getByRole("button", { name: "Add tag" }));
      else {
        fireEvent.click(screen.getByRole("button", { name: "Delete work" }));
        fireEvent.click(await screen.findByRole("button", { name: "Delete tag" }));
      }
      await screen.findByRole("button", {
        name: operation === "save" ? "Sign in with Google" : "Sign out",
      });
      await screen.findByText(operation === "save" ? /session expired/i : /does not have access/i);
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(screen.queryByText("#123456")).toBeNull();
      expect(client.getQueriesData({ queryKey: ["planner-session", owner.uid] })).toEqual([]);
      act(() => auth.emit(owner));
      expect(await screen.findByLabelText("Name")).toHaveValue("");
    },
  );
  it.each([204, 403])(
    "purges pending deletion before failed sign-out and ignores late %i",
    async (status) => {
      const pending = pendingResponse();
      fetchTags
        .mockResolvedValueOnce(Response.json([sample]))
        .mockReturnValueOnce(pending.promise)
        .mockResolvedValueOnce(Response.json([sample]));
      const client = await openTags();
      act(() => auth.emit(owner));
      fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Draft" } });
      fireEvent.click(screen.getByRole("button", { name: "Delete work" }));
      const logout = screen.getByText("Sign out");
      fireEvent.click(await screen.findByRole("button", { name: "Delete tag" }));
      await waitFor(() => expect(fetchTags).toHaveBeenCalledTimes(2));
      vi.mocked(signOutOfGoogle).mockRejectedValueOnce(new Error("offline"));
      fireEvent.click(logout);
      expect(client.getMutationCache().getAll()).toHaveLength(0);
      expect(client.getQueriesData({ queryKey: ["planner-session", owner.uid] })).toEqual([]);
      expect(screen.queryByRole("alertdialog")).toBeNull();
      await screen.findByText(/could not sign out/i);
      act(() => auth.emit(owner));
      expect(await screen.findByLabelText("Name")).toHaveValue("");
      await act(async () => pending.resolve(new Response(null, { status })));
      expect(screen.getByText("#123456")).toBeInTheDocument();
    },
  );
  it("loads only after owner verification and removes tag queries when signed out", async () => {
    fetchTags.mockResolvedValueOnce(Response.json([sample]));
    const client = await openTags();
    act(() => auth.emit(null));
    expect(await screen.findByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
    expect(fetchTags).not.toHaveBeenCalled();
    act(() => auth.emit(owner));
    expect(await screen.findByText("#123456")).toBeInTheDocument();
    vi.mocked(signOutOfGoogle).mockResolvedValueOnce(undefined);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
    expect(client.getQueriesData({ queryKey: ["planner-session", "owner"] })).toEqual([]);
    expect(screen.queryByText("#123456")).not.toBeInTheDocument();
  });

  it("denies other users before making a tag request", async () => {
    vi.mocked(verifySession).mockRejectedValueOnce(new AuthAccessError(403));
    await openTags();
    act(() => auth.emit({ ...owner, uid: "other" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("does not have access");
    expect(fetchTags).not.toHaveBeenCalled();
  });

  it("discards a catalog response that completes after the session ends", async () => {
    const pending = pendingResponse();
    fetchTags.mockReturnValueOnce(pending.promise);
    const client = await openTags();
    act(() => auth.emit(owner));
    await waitFor(() => expect(fetchTags).toHaveBeenCalledOnce());
    act(() => auth.emit(null));
    await screen.findByRole("button", { name: "Sign in with Google" });
    await act(async () => pending.resolve(Response.json([sample])));
    expect(fetchTags.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(client.getQueriesData({ queryKey: ["planner-session", "owner"] })).toEqual([]);
    expect(screen.queryByText("#123456")).not.toBeInTheDocument();
  });

  it("shows both field errors and preserves a draft through conflict and service failure", async () => {
    fetchTags.mockResolvedValueOnce(Response.json([sample]));
    await openTags();
    act(() => auth.emit(owner));
    const add = await screen.findByRole("button", { name: "Add tag" });
    const name = screen.getByLabelText("Name");
    const color = screen.getByLabelText("Hex color");
    const picker = screen.getByLabelText("Choose tag color");
    fireEvent.change(color, { target: { value: "#abc" } });
    fireEvent.click(add);
    await screen.findByText(/between 1 and 40/);
    expect(name).toHaveAccessibleDescription(/between 1 and 40/);
    expect(color).toHaveAccessibleDescription(/six-digit hex/);

    fireEvent.change(name, { target: { value: "Draft" } });
    fireEvent.input(picker, { target: { value: "#aabbcc" } });
    expect(color).toHaveValue("#AABBCC");
    fireEvent.change(color, { target: { value: "#4590ab" } });
    expect(picker).toHaveValue("#4590ab");

    fetchTags.mockResolvedValueOnce(new Response(null, { status: 409 }));
    fireEvent.click(add);
    await screen.findByText(/that name already exists/);
    expect(name).toHaveFocus();
    expect(name).toHaveValue("Draft");
    expect(color).toHaveValue("#4590ab");

    fireEvent.change(name, { target: { value: "Revised" } });
    fetchTags.mockResolvedValueOnce(new Response(null, { status: 503 }));
    fireEvent.click(add);
    expect(await screen.findByText(/could not save/i)).toHaveAttribute(
      "data-slot",
      "alert-description",
    );
    expect(name).toHaveValue("Revised");
    expect(color).toHaveValue("#4590ab");

    const created = {
      ...sample,
      id: "550e8400-e29b-41d4-a716-446655440001",
      name: "Revised",
      color: "#4590AB",
    };
    fetchTags
      .mockResolvedValueOnce(Response.json(created))
      .mockResolvedValueOnce(Response.json([sample, created]));
    fireEvent.click(add);
    await screen.findByRole("button", { name: "Edit Revised" });
    await waitFor(() => expect(name).toHaveValue(""));
    expect(color).toHaveValue("#059669");
    fireEvent.click(screen.getByRole("button", { name: "Edit Revised" }));
    expect(name).toHaveValue("Revised");
    fireEvent.change(name, { target: { value: "Unsaved" } });
    fireEvent.click(screen.getByRole("button", { name: "Edit work" }));
    expect(name).toHaveValue("work");
    expect(color).toHaveValue("#123456");
  });

  it("explains what deletion removes across the app, and lets a cancelled name be reused", async () => {
    fetchTags.mockResolvedValueOnce(Response.json([sample]));
    await openTags();
    act(() => auth.emit(owner));
    fireEvent.click(await screen.findByRole("button", { name: "Delete work" }));
    const warning = await screen.findByRole("alertdialog", { name: "Delete work?" });
    expect(warning).toHaveTextContent(
      /label from every item in Habits and Planner, including archived and completed items/,
    );
    expect(warning).toHaveTextContent(/The items themselves are kept/);

    // Escape preserves the tag: the catalog is untouched and nothing was sent.
    const cancel = within(warning).getByRole("button", { name: "Cancel" });
    await waitFor(() => expect(cancel).toHaveFocus());
    fireEvent.keyDown(cancel, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(fetchTags).toHaveBeenCalledTimes(1);
    expect(screen.getByText("#123456")).toBeInTheDocument();

    // Confirmed: the tag goes, and the same name returns under a new identity.
    const recreated = { ...sample, id: "550e8400-e29b-41d4-a716-446655440001" };
    fetchTags
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(Response.json(recreated))
      .mockResolvedValueOnce(Response.json([recreated]));
    fireEvent.click(screen.getByRole("button", { name: "Delete work" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete tag" }));
    await screen.findByText("You have no tags yet.");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "work" } });
    fireEvent.click(screen.getByRole("button", { name: "Add tag" }));
    expect(await screen.findByRole("button", { name: "Edit work" })).toBeInTheDocument();
    expect(screen.getAllByText("work")).toHaveLength(1);
    expect(fetchTags.mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(
      1,
    );
  });

  it("retries a load failure, validates hex, saves edits, and confirms deletion", async () => {
    fetchTags.mockResolvedValueOnce(new Response(null, { status: 503 }));
    fetchTags.mockResolvedValueOnce(Response.json([sample]));
    await openTags();
    act(() => auth.emit(owner));
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit work" }));
    const form = within(screen.getByRole("region", { name: "Edit work" }));
    fireEvent.change(form.getByLabelText("Hex color"), { target: { value: "#abc" } });
    fireEvent.click(form.getByRole("button", { name: "Save changes" }));
    expect(await form.findByText(/six-digit hex/)).toBeInTheDocument();
    expect(fetchTags).toHaveBeenCalledTimes(2);
    const updated = { ...sample, name: "Work plan", color: "#FE12AB" };
    fetchTags
      .mockResolvedValueOnce(Response.json(updated))
      .mockResolvedValueOnce(Response.json([updated]));
    fireEvent.change(form.getByLabelText("Name"), { target: { value: updated.name } });
    fireEvent.change(form.getByLabelText("Hex color"), { target: { value: "#fe12ab" } });
    fireEvent.click(form.getByRole("button", { name: "Save changes" }));
    const remove = await screen.findByRole("button", { name: "Delete Work plan" });
    expect(screen.getByText("#FE12AB")).toBeInTheDocument();
    fireEvent.click(remove);
    const firstDialog = await screen.findByRole("alertdialog", { name: "Delete Work plan?" });
    const cancel = within(firstDialog).getByRole("button", { name: "Cancel" });
    await waitFor(() => expect(cancel).toHaveFocus());
    fireEvent.keyDown(cancel, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() => expect(remove).toHaveFocus());
    expect(fetchTags).toHaveBeenCalledTimes(4);

    const pending = pendingResponse();
    fetchTags.mockReturnValueOnce(pending.promise);
    fireEvent.click(remove);
    const dialog = within(await screen.findByRole("alertdialog"));
    const confirm = dialog.getByRole("button", { name: "Delete tag" });
    confirm.focus();
    fireEvent.click(confirm);
    await waitFor(() => expect(confirm).toBeDisabled());
    fireEvent.keyDown(confirm, { key: "Escape" });
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await act(async () => pending.resolve(new Response(null, { status: 503 })));
    expect(await dialog.findByRole("alert")).toHaveTextContent(/could not save/i);
    fetchTags
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json([]));
    fireEvent.click(confirm);
    expect(await screen.findByText("You have no tags yet.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("heading", { name: "New tag" })).toHaveFocus());
    expect(fetchTags).toHaveBeenCalledTimes(7);
  });
});
