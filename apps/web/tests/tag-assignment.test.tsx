import { QueryClientProvider } from "@tanstack/react-query";
import { RouterContextProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { Button } from "@repo/ui/components/button";
import type { Tag } from "@repo/schemas/tag";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { isTagAssignmentError, TagLabels } from "@/features/tags/tag-assignment";
import { TagPicker } from "@/features/tags/tag-picker";
import { TagRequestError } from "@/features/tags/tag-client";
import { tagKeys } from "@/features/tags/tag-queries";
import { RequestError } from "@/shared/http/request.types";
import { createTestRouter, searchOption, testQueryClient } from "./test-utils";

const tag = (n: number, name = `tag ${n}`): Tag => ({
  id: `550e8400-e29b-41d4-a716-44665544000${n}`,
  name,
  color: `#12345${n}`,
});
const catalog = [
  tag(0, "work"),
  tag(1, "learning"),
  tag(2, "health"),
  tag(3, "travel"),
  tag(4, "personal"),
  tag(5, "focus"),
];
/** An ID the catalog no longer has, as a draft saved in another tab would carry. */
const gone = "550e8400-e29b-41d4-a716-446655440009";
const session: VerifiedSession = {
  user: { uid: "owner", getIdToken: async () => "token" },
  session: { uid: "owner" },
  key: ["planner-session", "owner", 3],
  signal: new AbortController().signal,
  getIdToken: async () => "token",
};

/** An editor that keeps its tag draft in local state and reports what a save would submit. */
function Harness({ initial }: { initial: string[] }) {
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState("not saved");
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setSaved(value.join(","));
      }}
    >
      <TagPicker session={session} value={value} onChange={setValue} />
      <Button type="submit">Save</Button>
      <Button type="button" variant="outline" onClick={() => setValue(initial)}>
        Cancel
      </Button>
      <output aria-label="Saved selection">{saved}</output>
      <TagLabels session={session} tagIds={value} />
    </form>
  );
}

/** What the harness's save would submit. */
const saved = () => screen.getByRole("status", { name: "Saved selection" });

/** The names the tag labels currently show. */
const labels = () =>
  within(screen.getByRole("list", { name: "Tags" }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);

/** Mounts the harness with one reply per catalog read; later reads repeat the last reply. */
async function mount(initial: string[], replies: Response[] = [Response.json(catalog)]) {
  const client = testQueryClient();
  const router = createTestRouter("/");
  await router.load();
  const last = replies.at(-1);
  if (!last) throw new Error("Missing catalog reply");
  const api = vi.fn<typeof fetch>();
  for (const reply of replies) api.mockResolvedValueOnce(reply);
  api.mockResolvedValue(last);
  vi.stubGlobal("fetch", api);
  render(
    <QueryClientProvider client={client}>
      <RouterContextProvider router={router}>
        <Harness initial={initial} />
      </RouterContextProvider>
    </QueryClientProvider>,
  );
  const picker = within(await screen.findByRole("group", { name: "Tags" }, { timeout: 3000 }));
  return { api, client, picker };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("tag picker", () => {
  it("filters tags for keyboard selection, explains the limit and frees a slot on removal", async () => {
    const { picker } = await mount([]);
    const choose = await picker.findByLabelText("Add a tag");
    choose.focus();
    fireEvent.input(choose, { target: { value: "no result" }, inputType: "insertText" });
    expect(await screen.findByText("No matching tags.")).toBeVisible();
    expect(fireEvent.keyDown(choose, { key: "Enter" })).toBe(false);
    expect(saved()).toHaveTextContent("not saved");
    fireEvent.input(choose, { target: { value: "ORk" }, inputType: "insertText" });
    const first = await screen.findByRole("option", { name: "work" });
    expect(screen.getAllByRole("option")).toEqual([first]);
    await waitFor(() => expect(choose).toHaveAttribute("aria-activedescendant", first.id));
    fireEvent.keyDown(choose, { key: "Enter" });
    await waitFor(() => expect(choose).toHaveValue(""));
    expect(choose).toHaveAttribute("placeholder", "Search tags");
    for (const choice of catalog.slice(1, 5)) {
      await searchOption(choose, choice.name);
    }
    const removes = picker.getAllByRole("button", { name: /^Remove / });
    expect(removes.map((button) => button.getAttribute("aria-label"))).toEqual(
      catalog.slice(0, 5).map((item) => "Remove " + item.name),
    );
    expect(choose).toBeDisabled();
    expect(choose).toHaveAttribute("placeholder", "Tag limit reached");
    expect(picker.getByRole("status")).toHaveTextContent(
      "You can choose up to 5 tags. Remove one to add another.",
    );
    expect(choose).toHaveAccessibleDescription(
      "You can choose up to 5 tags. Remove one to add another.",
    );

    // Remove the second tag from its own button: focus passes to the chip that takes its place.
    const second = removes[1];
    const third = removes[2];
    if (!second || !third) throw new Error("Missing remove buttons");
    second.focus();
    fireEvent.click(second);
    expect(third).toHaveFocus();
    expect(choose).toBeEnabled();
    await searchOption(choose, "focus");
    expect(picker.getAllByRole("button", { name: /^Remove / })).toHaveLength(5);

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(saved()).toHaveTextContent([0, 2, 3, 4, 5].map((n) => tag(n).id).join(","));
    // Cancel hands back the confirmed selection, not the edited one.
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(picker.queryByRole("button", { name: /^Remove / })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(saved()).toHaveTextContent(/^$/);
  });

  it("keeps an unavailable selection for review without spending a slot", async () => {
    const { picker } = await mount([gone, tag(0).id]);
    const lost = await picker.findByRole("button", { name: "Remove unavailable tag" });
    expect(picker.getByRole("status")).toHaveTextContent(
      "1 selected tag is no longer in your catalog. Review it before saving.",
    );
    expect(picker.getByLabelText("Add a tag")).toBeEnabled();
    expect(picker.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "work",
      "Unavailable tag",
    ]);
    fireEvent.click(lost);
    expect(picker.queryByRole("status")).toBeNull();
    expect(picker.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["work"]);
    expect(picker.getByRole("list", { name: "Selected tags" })).toHaveTextContent(/^work$/);
  });

  it("points to Tags for an empty catalog and still saves an untagged item", async () => {
    const { picker } = await mount([], [Response.json([])]);
    expect(await screen.findByText("You have no tags yet.")).toBeVisible();
    expect(screen.getByRole("link", { name: "Manage tags" })).toHaveAttribute("href", "/tags");
    expect(picker.queryByLabelText("Add a tag")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(saved()).toHaveTextContent(/^$/);
  });

  it("still points to Tags when no router is mounted, as in bare component tests", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => Response.json([])),
    );
    const client = testQueryClient();
    render(
      <QueryClientProvider client={client}>
        <TagPicker session={session} value={[]} onChange={() => undefined} />
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("link", { name: "Manage tags" })).toHaveAttribute(
      "href",
      "/tags",
    );
    expect(screen.getByRole("group", { name: "Tags" })).toHaveTextContent("You have no tags yet.");
  });

  it("offers retry after a failed read without blocking other edits or saving", async () => {
    const { picker, api } = await mount(
      [tag(0).id],
      [new Response(null, { status: 503 }), Response.json(catalog)],
    );
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load your tags.");
    // Names are unknown until a read succeeds, so the draft is kept but not shown as changed.
    expect(picker.queryByRole("button", { name: /^Remove / })).toBeNull();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("button", { name: "Remove work" })).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(api).toHaveBeenCalledTimes(2);
  });

  it("renders five 40-character names in full inside wrapping chips", async () => {
    const names = [0, 1, 2, 3, 4].map((n) => tag(n, String(n).repeat(40)));
    const { picker } = await mount(
      names.map((item) => item.id),
      [Response.json(names)],
    );
    const selected = await picker.findByRole("list", { name: "Selected tags" });
    expect(selected).toHaveClass("flex-wrap", "min-w-0");
    const chips = within(selected).getAllByRole("listitem");
    expect(chips).toHaveLength(5);
    for (const [index, chip] of chips.entries()) {
      const item = names[index];
      if (!item) throw new Error("Missing fixture");
      expect(chip).toHaveClass("min-w-0", "max-w-full");
      const name = chip.querySelector(".wrap-anywhere");
      expect(name).toHaveTextContent(item.name);
      expect(name).not.toHaveAttribute("style");
      // The swatch alone carries the color, and it is decorative.
      expect(chip.querySelector('[aria-hidden="true"]')).toHaveAttribute("style");
    }
  });

  it("recognizes only the API's unavailable-tag rejection", () => {
    expect(isTagAssignmentError(new RequestError(400, "A selected tag is gone", "tagIds"))).toBe(
      true,
    );
    for (const other of [
      new RequestError(400, "Invalid habit input"),
      new RequestError(409, "Stale revision", "tagIds"),
      new TagRequestError(400, "Invalid tag input"),
      new Error("tagIds"),
      undefined,
    ])
      expect(isTagAssignmentError(other)).toBe(false);
  });
});

describe("tag labels", () => {
  it("follow catalog order and current names, with decorative swatches", async () => {
    const { client } = await mount([tag(3).id, tag(1).id]);
    expect(await screen.findByRole("list", { name: "Tags" })).toBeVisible();
    expect(labels()).toEqual(["learning", "travel"]);
    for (const chip of within(screen.getByRole("list", { name: "Tags" })).getAllByRole(
      "listitem",
    )) {
      expect(chip.querySelector(".wrap-anywhere")).not.toHaveAttribute("style");
      expect(chip.querySelector('[aria-hidden="true"]')).toHaveAttribute("style");
    }
    // A rename and recolor reach the labels without refetching the item.
    const renamed = catalog.map((item) =>
      item.id === tag(1).id ? { ...item, name: "study", color: "#ABCDEF" } : item,
    );
    await act(async () => client.setQueryData(tagKeys(session), renamed));
    await waitFor(() => expect(labels()).toEqual(["study", "travel"]));
    // A confirmed deletion removes the label at once.
    await act(async () =>
      client.setQueryData(
        tagKeys(session),
        renamed.filter((item) => item.id !== tag(3).id),
      ),
    );
    await waitFor(() => expect(labels()).toEqual(["study"]));
  });

  it("show nothing for an untagged item and never read the catalog for it", async () => {
    const api = vi.fn<typeof fetch>(async () => Response.json(catalog));
    const client = testQueryClient();
    render(
      <QueryClientProvider client={client}>
        <TagLabels session={session} tagIds={[]} />
      </QueryClientProvider>,
    );
    expect(screen.queryByRole("list", { name: "Tags" })).toBeNull();
    expect(api).not.toHaveBeenCalled();
  });

  it("say tags could not load instead of showing a tagged item as untagged", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => new Response(null, { status: 503 })),
    );
    const client = testQueryClient();
    render(
      <QueryClientProvider client={client}>
        <TagLabels session={session} tagIds={[tag(0).id]} />
      </QueryClientProvider>,
    );
    expect(await screen.findByText(/Could not load tags/)).toBeVisible();
    expect(screen.queryByRole("list", { name: "Tags" })).toBeNull();
  });
});
