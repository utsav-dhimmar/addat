import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CreateHabitForm } from "@/features/habits/habit-forms";
import { TagCatalog } from "@/features/tags/tag-catalog";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { chooseOption, renderWithQuery, stubFeatureFetch } from "./test-utils";

const session: VerifiedSession = {
  key: ["planner-session", "owner", 1],
  session: { uid: "owner" },
  user: { uid: "owner", getIdToken: async () => "token" },
  getIdToken: async () => "token",
  signal: new AbortController().signal,
};

// jsdom has a dialog element but no modal lifecycle. Exercise the browser path here.
beforeEach(() => {
  const prototype = HTMLDialogElement.prototype;
  if (typeof prototype.showModal === "function") return;
  prototype.showModal = function () {
    this.open = true;
  };
  prototype.close = function () {
    this.open = false;
  };
  return () => {
    Reflect.deleteProperty(prototype, "showModal");
    Reflect.deleteProperty(prototype, "close");
  };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("opens a blank habit editor, keeps failed saves editable and closes after success", async () => {
  const tag = { id: crypto.randomUUID(), name: "Learning", color: "#123456" };
  const api = vi
    .fn<typeof fetch>()
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce(
      Response.json({
        id: crypto.randomUUID(),
        name: "Read",
        type: "boolean",
        startDate: "2026-12-19",
        archivedDate: null,
        tagIds: [tag.id],
        tagRevision: 0,
      }),
    );
  stubFeatureFetch(
    api,
    vi.fn<typeof fetch>(async () => Response.json([tag])),
  );
  renderWithQuery(<CreateHabitForm session={session} />);
  const trigger = screen.getByRole("button", { name: "New habit" });
  expect(screen.queryByLabelText("Name")).toBeNull();
  fireEvent.click(trigger);
  const editor = within(screen.getByRole("dialog", { name: "New habit" }));
  const name = editor.getByLabelText("Name");
  expect(name).toHaveFocus();
  const type = editor.getByRole("combobox", { name: "Type" });
  fireEvent.click(type);
  expect(await editor.findByRole("option", { name: "Quantity" })).toBeVisible();
  fireEvent.keyDown(editor.getByRole("listbox"), { key: "Escape" });
  await waitFor(() => expect(type).toHaveAttribute("aria-expanded", "false"));
  await chooseOption(type, "Quantity");
  expect(editor.getByLabelText("Daily target")).toBeVisible();
  await chooseOption(type, "Yes or no");
  const tags = await editor.findByRole("combobox", { name: "Add a tag" });
  fireEvent.input(tags, { target: { value: "earn" }, inputType: "insertText" });
  fireEvent.click(await editor.findByRole("option", { name: "Learning" }));
  expect(editor.getByRole("button", { name: "Remove Learning" })).toBeVisible();
  fireEvent.change(name, { target: { value: "Read" } });
  const save = editor.getByRole("button", { name: "Add habit" });
  fireEvent.click(save);
  await editor.findByRole("alert");
  expect(name).toHaveValue("Read");
  fireEvent.click(save);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(trigger).toBeInTheDocument();
  fireEvent.click(trigger);
  expect(screen.getByLabelText("Name")).toHaveValue("");
});

it("cancels a tag edit without saving and starts a fresh tag", async () => {
  const api = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json([{ id: crypto.randomUUID(), name: "work", color: "#123456" }]),
    );
  // The Tags page's own read is the catalog, so it takes the plain stub.
  vi.stubGlobal("fetch", api);
  renderWithQuery(<TagCatalog session={session} />);
  fireEvent.click(await screen.findByRole("button", { name: "Edit work" }));
  const dialog = screen.getByRole("dialog", { name: "Edit work" });
  const name = within(dialog).getByLabelText("Name");
  expect(name).toHaveValue("work");
  fireEvent.change(name, { target: { value: "Draft" } });
  fireEvent(dialog, new Event("cancel", { cancelable: true }));
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "New tag" }));
  expect(screen.getByLabelText("Name")).toHaveValue("");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(api).toHaveBeenCalledTimes(1);
});
