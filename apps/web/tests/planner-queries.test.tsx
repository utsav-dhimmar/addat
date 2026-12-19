import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClientProvider, focusManager } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { weekDates } from "@repo/domain/iso-week";
import { readWeek } from "@/features/planner/planner-client";
import { datedOptions, refreshWeeks, rollover, useWeek } from "@/features/planner/planner-queries";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { testQueryClient } from "./test-utils";
const user = { uid: "owner", getIdToken: async () => "token" };
const s: VerifiedSession = {
  user,
  session: { uid: user.uid },
  key: ["planner-session", "owner", 1],
  signal: new AbortController().signal,
  getIdToken: user.getIdToken,
};
const monday = "2026-12-28",
  next = "2027-01-04";
const plan = {
  monday,
  today: "2027-01-03",
  dates: weekDates(monday),
  label: "2026-W53",
  timeZone: "UTC",
  text: { revision: 0, notes: "", focus: "" },
  tasks: [],
  templates: [],
};
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  focusManager.setFocused(undefined);
});
it("rejects invalid payloads and cancelled reads", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({})),
  );
  await expect(readWeek(s, s.signal)).rejects.toThrow();
  await expect(readWeek(s, AbortSignal.abort())).rejects.toThrow();
});
it("scopes moves, schedule edits and freshness", async () => {
  const client = testQueryClient();
  const keys = [monday, next, "2027-01-11"].map((d) => datedOptions(s, d).queryKey);
  const all = [...keys, [...s.key, "habits"], [...s.key, "tags"]];
  all.forEach((k) => client.setQueryData(k, plan));
  const stale = () => all.map((k) => client.getQueryState(k)?.isInvalidated);
  expect(datedOptions(s, next).staleTime).toBe(60000);
  await refreshWeeks(client, s, monday, {
    kind: "task",
    id: "id",
    value: { date: next, revision: 1, title: "Task", done: false },
  });
  expect(stale()).toEqual([true, true, false, false, false]);
  await refreshWeeks(client, s, monday, {
    kind: "schedule",
    id: "id",
    value: { revision: 2, action: "stop", date: next },
  });
  expect(stale()).toEqual([true, true, true, false, false]);
});
it("retries entry, pins the week across midnight and reloads Today", async () => {
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2027-01-03T23:59:59Z"));
  expect(rollover(plan, Date.now())).toBe(2000);
  const api = vi.fn(async () => Response.json(plan)).mockRejectedValueOnce(Error());
  vi.stubGlobal("fetch", api);
  const client = testQueryClient();
  const { result } = renderHook(() => useWeek(s), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await waitFor(() => expect(result.current.error).toBe(true));
  await act(async () => {
    await result.current.retry();
  });
  await waitFor(() => expect(result.current.plan?.monday).toBe(monday));
  clock.mockReturnValue(Date.parse("2027-01-04T00:00:10Z"));
  api.mockResolvedValueOnce(Response.json({ ...plan, today: next }));
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  await waitFor(() => expect(result.current.plan?.today).toBe(next));
  expect(result.current.plan?.monday).toBe(monday);
  let late: ((response: Response) => void) | undefined;
  api.mockImplementationOnce(
    () =>
      new Promise<Response>((resolve) => {
        late = resolve;
      }),
  );
  act(() => result.current.select("2027-01-11"));
  await waitFor(() => expect(api).toHaveBeenCalledTimes(4));
  api.mockResolvedValueOnce(
    Response.json({ ...plan, monday: next, today: next, dates: weekDates(next) }),
  );
  act(() => result.current.select());
  await waitFor(() => expect(result.current.plan?.monday).toBe(next));
  await act(async () => late?.(Response.json(plan)));
  expect(result.current.plan?.monday).toBe(next);
});
