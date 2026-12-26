import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { VerifiedSession } from "@/features/auth/auth.types";
import {
  habitHistoryKey,
  habitTodayKey,
  useHabits,
  useHabitHistory,
  useHabitMutation,
  useRefreshHabitHistory,
} from "@/features/habits/habit-queries";
import { tagKeys, tagListQueryOptions, useTagCatalog } from "@/features/tags/tag-queries";
import { testQueryClient } from "./test-utils";

const id = "550e8400-e29b-41d4-a716-446655440000";
const session: VerifiedSession = {
  user: { uid: "owner", getIdToken: async () => "token" },
  session: { uid: "owner" },
  key: ["planner-session", "owner", 7],
  signal: new AbortController().signal,
  getIdToken: async () => "token",
};
const rangeA = { from: "2026-12-01", to: "2026-12-07" };
const rangeB = { from: "2026-12-08", to: "2026-12-14" };

const list = { today: rangeA.to, timeZone: "UTC", habits: [], todayEntries: [] };
const tag = { id, name: "work", color: "#123456" };

function pendingResponse() {
  let resolveResponse: ((response: Response) => void) | undefined;
  const promise = new Promise<Response>((resolve) => {
    resolveResponse = resolve;
  });
  function finish(response: Response) {
    if (!resolveResponse) throw new Error("No pending response");
    resolveResponse(response);
  }
  return { promise, finish };
}

function wrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("feature-owned query behavior", () => {
  it("reuses list, range and catalog reads at 30 seconds and refetches at 60", async () => {
    const client = testQueryClient();
    const start = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(start);

    const fetchMock = vi.fn<typeof fetch>(async (url) => {
      const path = String(url);
      if (path.includes("/tags")) return Response.json([]);
      return Response.json(path.includes("?") ? { entries: [] } : list);
    });
    vi.stubGlobal("fetch", fetchMock);
    const mount = () =>
      renderHook(
        () => [
          useHabits(session).isSuccess,
          useHabitHistory(session, id, rangeA).isSuccess,
          useTagCatalog(session).list.isSuccess,
        ],
        { wrapper: wrapper(client) },
      );
    const first = mount();
    await waitFor(() => expect(first.result.current).toEqual([true, true, true]));
    first.unmount();
    clock.mockReturnValue(start + 30_000);
    const second = mount();
    expect(second.result.current).toEqual([true, true, true]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    second.unmount();
    clock.mockReturnValue(start + 60_000);
    mount();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(6));
  });

  it("keeps history ranges isolated when refreshing the loaded one", async () => {
    const client = testQueryClient();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useRefreshHabitHistory(session), {
      wrapper: wrapper(client),
    });

    await act(async () => {
      await result.current(id, rangeA);
    });

    expect(invalidate).toHaveBeenCalledWith({ queryKey: habitHistoryKey(session, id, rangeA) });
    expect(invalidate).not.toHaveBeenCalledWith({
      queryKey: habitHistoryKey(session, id, rangeB),
    });
  });

  it("refreshes active habits immediately and inactive history on reopening", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json(list))
      .mockResolvedValueOnce(Response.json({ entries: [] }));
    vi.stubGlobal("fetch", fetchMock);
    const client = testQueryClient();
    const history = habitHistoryKey(session, id, rangeA);
    client.setQueryData(habitTodayKey(session), list);
    client.setQueryData(history, { entries: [] });
    client.setQueryData(tagKeys(session), [tag]);
    const { result } = renderHook(
      () => ({ list: useHabits(session), write: useHabitMutation(session) }),
      { wrapper: wrapper(client) },
    );

    await act(async () => {
      await result.current.write.mutateAsync({ action: "clear", id, date: rangeA.to });
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/habits");
    expect(client.getQueryState(history)?.isInvalidated).toBe(true);
    expect(client.getQueryState(tagKeys(session))?.isInvalidated).toBe(false);
    renderHook(() => useHabitHistory(session, id, rangeA), { wrapper: wrapper(client) });
    await waitFor(() => expect(client.getQueryState(history)?.isInvalidated).toBe(false));
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("removes a confirmed delete while only the catalog is refreshing", async () => {
    const refresh = pendingResponse();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockReturnValueOnce(refresh.promise);
    vi.stubGlobal("fetch", fetchMock);
    const client = testQueryClient();
    client.setQueryData(tagKeys(session), [tag]);
    client.setQueryData(habitTodayKey(session), list);
    const { result } = renderHook(() => useTagCatalog(session), { wrapper: wrapper(client) });
    await act(async () => {
      const write = result.current.mutation.mutateAsync({ method: "DELETE", id });
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
      expect(client.getQueryData(tagKeys(session))).toEqual([]);
      refresh.finish(Response.json([]));
      await write;
    });
    expect(client.getQueryState(tagKeys(session))?.isInvalidated).toBe(false);
    expect(client.getQueryState(habitTodayKey(session))?.isInvalidated).toBe(false);
  });

  it("supersedes an in-flight catalog refresh when a confirmed delete is applied", async () => {
    const stale = pendingResponse();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockReturnValueOnce(stale.promise)
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json([]));
    vi.stubGlobal("fetch", fetchMock);
    const client = testQueryClient();
    client.setQueryData(tagKeys(session), [tag]);
    client.setQueryData(habitTodayKey(session), list);
    const { result } = renderHook(() => useTagCatalog(session), { wrapper: wrapper(client) });
    const read = client.refetchQueries({ queryKey: tagKeys(session) });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await act(async () => {
      await result.current.mutation.mutateAsync({ method: "DELETE", id });
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    });
    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(client.getQueryData(tagKeys(session))).toEqual([]);
    await act(async () => {
      stale.finish(Response.json([tag]));
      await read;
    });
    expect(client.getQueryData(tagKeys(session))).toEqual([]);
    expect(client.getQueryState(tagKeys(session))?.fetchStatus).toBe("idle");
    expect(client.getQueryState(habitTodayKey(session))?.isInvalidated).toBe(false);
  });

  it("cancels a stale catalog read before a confirmed delete updates the cache", async () => {
    const stale = pendingResponse();
    const deletion = pendingResponse();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockReturnValueOnce(stale.promise)
      .mockReturnValueOnce(deletion.promise)
      .mockResolvedValueOnce(Response.json([]));
    vi.stubGlobal("fetch", fetchMock);
    const client = testQueryClient();
    client.setQueryData(tagKeys(session), [tag]);
    client.setQueryData(habitTodayKey(session), list);
    // A refresh is in flight with nobody observing the catalog.
    const read = client
      .fetchQuery({ ...tagListQueryOptions(session), staleTime: 0 })
      .catch(() => undefined);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const { result, unmount } = renderHook(() => useTagCatalog(session), {
      wrapper: wrapper(client),
    });
    const write = result.current.mutation.mutateAsync({ method: "DELETE", id });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    // The catalog view closes before the deletion is confirmed, so no observer remains.
    unmount();
    await act(async () => {
      deletion.finish(new Response(null, { status: 204 }));
      await write;
    });
    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(client.getQueryData(tagKeys(session))).toEqual([]);
    // The old read answers last, with the deleted tag, and is ignored.
    await act(async () => {
      stale.finish(Response.json([tag]));
      await read;
    });
    expect(client.getQueryData(tagKeys(session))).toEqual([]);
    expect(client.getQueryState(tagKeys(session))?.isInvalidated).toBe(true);
    expect(client.getQueryState(habitTodayKey(session))?.isInvalidated).toBe(false);
  });

  it("gives a recreated tag its own identity without touching habit freshness", async () => {
    const recreated = { ...tag, id: "550e8400-e29b-41d4-a716-446655440001" };
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(Response.json(recreated))
      .mockResolvedValueOnce(Response.json([recreated]));
    vi.stubGlobal("fetch", fetchMock);
    const client = testQueryClient();
    client.setQueryData(tagKeys(session), [tag]);
    client.setQueryData(habitTodayKey(session), list);
    const { result } = renderHook(() => useTagCatalog(session), { wrapper: wrapper(client) });
    await act(async () => {
      await result.current.mutation.mutateAsync({ method: "DELETE", id });
      await result.current.mutation.mutateAsync({
        method: "POST",
        value: { name: tag.name, color: tag.color },
      });
    });
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/tags");
    // The same name returns under a new ID; nothing refers to the deleted one.
    expect(client.getQueryData(tagKeys(session))).toEqual([recreated]);
    expect(client.getQueryData(habitTodayKey(session))).toEqual(list);
    expect(client.getQueryState(habitTodayKey(session))?.isInvalidated).toBe(false);
  });

  it("keeps confirmed data without refreshing after a rejected edit", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({}, { status: 400 }));
    vi.stubGlobal("fetch", fetchMock);
    const client = testQueryClient();
    client.setQueryData(tagKeys(session), [tag]);
    const { result } = renderHook(() => useTagCatalog(session), { wrapper: wrapper(client) });
    await act(async () => {
      await expect(
        result.current.mutation.mutateAsync({
          method: "PATCH",
          id,
          value: { name: "updated", color: tag.color },
        }),
      ).rejects.toMatchObject({ status: 400 });
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(tagKeys(session))).toEqual([tag]);
    expect(client.getQueryState(tagKeys(session))?.isInvalidated).toBe(false);
  });

  it("ignores a late deletion after the same owner starts another session", async () => {
    const lifetime = new AbortController();
    const previous = { ...session, signal: lifetime.signal };
    const next: VerifiedSession = { ...session, key: ["planner-session", "owner", 8] };
    const response = pendingResponse();
    const fetchMock = vi.fn<typeof fetch>().mockReturnValue(response.promise);
    vi.stubGlobal("fetch", fetchMock);
    const client = testQueryClient();
    client.setQueryData(tagKeys(previous), [tag]);
    const { result, unmount } = renderHook(() => useTagCatalog(previous), {
      wrapper: wrapper(client),
    });
    const write = result.current.mutation.mutateAsync({ method: "DELETE", id });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    unmount();
    lifetime.abort();
    client.removeQueries({ queryKey: previous.key });
    client.setQueryData(tagKeys(next), [tag]);
    response.finish(new Response(null, { status: 204 }));
    await expect(write).rejects.toThrow();
    expect(client.getQueriesData({ queryKey: previous.key })).toEqual([]);
    expect(client.getQueryData(tagKeys(next))).toEqual([tag]);
    expect(client.getQueryState(tagKeys(next))?.isInvalidated).toBe(false);
  });
});
