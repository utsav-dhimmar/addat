import { afterEach, describe, expect, it, vi } from "vitest";
import type { VerifiedSession } from "@/features/auth/auth.types";
import {
  HabitRequestError,
  listHabitHistory,
  listHabits,
  mutateHabit,
} from "@/features/habits/habit-client";
import { changeTag, listTags, TagRequestError } from "@/features/tags/tag-client";
import { isTagAssignmentError } from "@/features/tags/tag-assignment";

const id = "550e8400-e29b-41d4-a716-446655440000";
const access: VerifiedSession = {
  user: { uid: "owner", getIdToken: async () => "token" },
  session: { uid: "owner" },
  key: ["planner-session", "owner", 1],
  signal: new AbortController().signal,
  getIdToken: async () => "token",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("tag client", () => {
  it("encodes item identifiers and validates the create response", async () => {
    const tag = { id, name: "work", color: "#ABCDEF" };
    const fetchMock = vi.fn<typeof fetch>(async () => json(tag));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      changeTag(access, { method: "POST", value: { name: "work", color: "#abcdef" } }),
    ).resolves.toEqual(tag);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/tags");

    await changeTag(access, {
      method: "PATCH",
      id: "a/b c",
      value: { name: "work", color: "#abcdef" },
    });
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/tags/a%2Fb%20c");
  });

  it("maps duplicate and missing tags to operation feedback", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json({ error: "conflict" }, 409))
      .mockResolvedValueOnce(json({ error: "gone" }, 404));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      changeTag(access, { method: "POST", value: { name: "work", color: "#abcdef" } }),
    ).rejects.toEqual(new TagRequestError(409, "A tag with that name already exists."));
    await expect(changeTag(access, { method: "DELETE", id })).rejects.toEqual(
      new TagRequestError(404, "That tag no longer exists. Reload your tags and try again."),
    );
  });

  it("rejects a malformed catalog response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => json({ unexpected: true })),
    );
    await expect(listTags(access, new AbortController().signal)).rejects.toThrow();
  });

  it("completes an empty delete without decoding a body", async () => {
    const response = new Response(null, { status: 204 });
    const jsonSpy = vi.spyOn(response, "json");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => response),
    );

    await expect(changeTag(access, { method: "DELETE", id })).resolves.toBeUndefined();
    expect(jsonSpy).not.toHaveBeenCalled();
  });
});

describe("habit client", () => {
  const signal = new AbortController().signal;

  it("encodes the habit id and date in history and entry paths", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json({ entries: [] }))
      .mockResolvedValueOnce(
        json({
          habitId: id,
          date: "2026-12-07",
          type: "boolean",
          value: true,
          complete: true,
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await listHabitHistory(access, "a/b", { from: "2026-12-01", to: "2026-12-07" }, signal);
    expect(fetchMock.mock.calls[0]?.[0]).toContain("/api/habits/a%2Fb/entries?");

    await mutateHabit(access, {
      action: "save",
      id,
      date: "2026-12-07",
      entry: { value: true },
    });
    expect(fetchMock.mock.calls[1]?.[0]).toBe(`/api/habits/${id}/entries/2026-12-07`);
  });

  it("validates list responses and preserves recoverable failures", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json({ unexpected: true }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listHabits(access, signal)).rejects.toThrow();
    await expect(
      mutateHabit(access, {
        action: "save",
        id,
        date: "2026-12-07",
        entry: { value: 12 },
      }),
    ).rejects.toThrow("Could not save the change");
  });

  it("keeps the status and field of a rejection so a conflict and an unavailable tag can be told apart", async () => {
    const change = { action: "setTags" as const, tagIds: [id], tagRevision: 0 };
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        json({ error: "A selected tag is no longer in your catalog.", field: "tagIds" }, 400),
      )
      .mockResolvedValueOnce(
        json({ error: "This habit's tags were changed by another save." }, 409),
      )
      .mockResolvedValueOnce(json({ error: "Invalid habit input" }, 400));
    vi.stubGlobal("fetch", fetchMock);

    const unavailable = await mutateHabit(access, {
      action: "change",
      id,
      change,
    }).catch((error: unknown) => error);
    expect(unavailable).toEqual(
      new HabitRequestError(400, "A selected tag is no longer in your catalog.", "tagIds"),
    );
    expect(isTagAssignmentError(unavailable)).toBe(true);
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(JSON.stringify(change));

    const conflict = await mutateHabit(access, { action: "change", id, change }).catch(
      (error: unknown) => error,
    );
    expect(conflict).toMatchObject({ status: 409 });
    expect(isTagAssignmentError(conflict)).toBe(false);

    // A validation failure carries no field, so it is never mistaken for a lost tag.
    const invalid = await mutateHabit(access, { action: "change", id, change }).catch(
      (error: unknown) => error,
    );
    expect(invalid).toEqual(new HabitRequestError(400, "Invalid habit input"));
    expect(isTagAssignmentError(invalid)).toBe(false);
  });
});
