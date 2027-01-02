import { yearOptions, useYear, useMilestoneSave } from "@/features/planner/milestone-queries";
import { readYear } from "@/features/planner/milestone-client";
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
it("refreshes one week for a single date's tags, both for a tagged move and every week for a tag schedule edit", async () => {
  const client = testQueryClient();
  const keys = [monday, next, "2027-01-11"].map((d) => datedOptions(s, d).queryKey);
  const all = [...keys, [...s.key, "tags"]];
  all.forEach((k) => client.setQueryData(k, plan));
  const stale = () => all.map((k) => client.getQueryState(k)?.isInvalidated);
  await refreshWeeks(client, s, next, {
    kind: "occurrence",
    id: "id",
    date: next,
    value: {
      revision: 1,
      templateRevision: 1,
      action: "setTags",
      tagIds: ["550e8400-e29b-41d4-a716-446655440000"],
    },
  });
  expect(stale()).toEqual([false, true, false, false]);
  await refreshWeeks(client, s, monday, {
    kind: "task",
    id: "id",
    value: { date: next, revision: 1, title: "Task", done: false, tagIds: [] },
  });
  expect(stale()).toEqual([true, true, false, false]);
  await refreshWeeks(client, s, monday, {
    kind: "schedule",
    id: "id",
    value: { revision: 2, action: "setTags", date: next, tagIds: [] },
  });
  // The catalog itself is never refetched for a planner write.
  expect(stale()).toEqual([true, true, true, false]);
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
const year = { year: "2027", today: "2027-12-31", timeZone: "UTC", milestones: [] };
const yearView = { ...year, year: "2027" };
const viewWrapper = (client: ReturnType<typeof testQueryClient>) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
const plannerView = () => ({ week: useWeek(s), year: useYear(s) });
it("reuses fresh Planner discovery and dated reads after remounting, then refreshes discovery at 60 seconds", async () => {
  const start = Date.parse("2027-01-03T12:00:00Z");
  const clock = vi.spyOn(Date, "now").mockReturnValue(start);
  const api = vi.fn<typeof fetch>(async (url) => {
    const path = String(url);
    if (path === "/api/planner/week") return Response.json(plan);
    if (path.startsWith("/api/planner/milestones?"))
      return Response.json({
        ...yearView,
        year: new URL(path, "http://local").searchParams.get("year"),
      });
    return Response.json(yearView);
  });
  vi.stubGlobal("fetch", api);
  const client = testQueryClient();
  const mount = () => renderHook(plannerView, { wrapper: viewWrapper(client) });

  const first = mount();
  await waitFor(() => expect(first.result.current.week.plan?.monday).toBe(monday));
  await waitFor(() => expect(first.result.current.year.plan?.year).toBe("2027"));
  expect(api).toHaveBeenCalledTimes(2);

  first.unmount();
  clock.mockReturnValue(start + 30_000);
  const second = mount();
  await waitFor(() => expect(second.result.current.week.plan?.monday).toBe(monday));
  await waitFor(() => expect(second.result.current.year.plan?.year).toBe("2027"));
  expect(api).toHaveBeenCalledTimes(2);
  expect(second.result.current.week.selected).toBe(monday);
  expect(second.result.current.year.selected).toBe("2027");

  second.unmount();
  clock.mockReturnValue(start + 60_000);
  const third = mount();
  await waitFor(() => expect(api).toHaveBeenCalledTimes(4));
  await waitFor(() => expect(third.result.current.week.plan?.monday).toBe(monday));
  await waitFor(() => expect(third.result.current.year.plan?.year).toBe("2027"));
});

it("refreshes only the current week and year for explicit Today and This year actions", async () => {
  const start = Date.parse("2027-01-03T12:00:00Z");
  vi.spyOn(Date, "now").mockReturnValue(start);
  const api = vi.fn<typeof fetch>(async (url) =>
    String(url).includes("milestones") ? Response.json(yearView) : Response.json(plan),
  );
  vi.stubGlobal("fetch", api);
  const client = testQueryClient();
  const otherWeek = datedOptions(s, next).queryKey;
  const otherYear = yearOptions(s, "2028").queryKey;
  client.setQueryData(otherWeek, { ...plan, monday: next, dates: weekDates(next) });
  client.setQueryData(otherYear, { ...yearView, year: "2028" });
  const { result } = renderHook(plannerView, { wrapper: viewWrapper(client) });
  await waitFor(() => expect(result.current.week.plan?.monday).toBe(monday));
  await waitFor(() => expect(result.current.year.plan?.year).toBe("2027"));
  expect(api).toHaveBeenCalledTimes(2);

  act(() => {
    result.current.week.select();
    result.current.year.select();
  });
  await waitFor(() => expect(api).toHaveBeenCalledTimes(4));
  await waitFor(() => expect(result.current.week.plan?.monday).toBe(monday));
  await waitFor(() => expect(result.current.year.plan?.year).toBe("2027"));
  expect(client.getQueryState(otherWeek)?.isInvalidated).toBe(false);
  expect(client.getQueryState(otherYear)?.isInvalidated).toBe(false);
  expect(client.getQueryData<typeof plan>(otherWeek)?.monday).toBe(next);
  expect(client.getQueryData<typeof yearView>(otherYear)?.year).toBe("2028");
});

it("refreshes fresh discovery reads when the owner date crossed while Planner was away", async () => {
  const start = Date.parse("2027-01-03T23:59:30Z");
  const clock = vi.spyOn(Date, "now").mockReturnValue(start);
  const nextPlan = {
    ...plan,
    monday: next,
    today: "2027-01-04",
    dates: weekDates(next),
    label: "2027-W01",
  };
  const startYear = { ...yearView, today: "2027-01-03" };
  const nextYear = { ...startYear, today: "2027-01-04" };
  const api = vi.fn<typeof fetch>(async (url) => {
    const path = String(url);
    if (path === "/api/planner/week") return Response.json(clock() === start ? plan : nextPlan);
    if (path.startsWith("/api/planner/milestones?"))
      return Response.json(clock() === start ? startYear : nextYear);
    return Response.json(clock() === start ? startYear : nextYear);
  });
  vi.stubGlobal("fetch", api);
  const client = testQueryClient();
  const mount = () => renderHook(plannerView, { wrapper: viewWrapper(client) });

  const first = mount();
  await waitFor(() => expect(first.result.current.week.plan?.monday).toBe(monday));
  await waitFor(() => expect(first.result.current.year.plan?.year).toBe("2027"));
  expect(api).toHaveBeenCalledTimes(2);
  first.unmount();

  clock.mockReturnValue(Date.parse("2027-01-04T00:00:05Z"));
  const second = mount();
  await waitFor(() => expect(api).toHaveBeenCalledTimes(4));
  await waitFor(() => expect(second.result.current.week.plan?.monday).toBe(next));
  await waitFor(() => expect(second.result.current.year.plan?.today).toBe("2027-01-04"));
  expect(second.result.current.week.selected).toBe(next);
  expect(second.result.current.year.selected).toBe("2027");
});
it("rejects cancelled, malformed and mismatched yearly reads", async () => {
  const api = vi.fn(async () => Response.json(year)).mockResolvedValueOnce(Response.json({}));
  vi.stubGlobal("fetch", api);
  await expect(readYear(s, s.signal)).rejects.toThrow();
  await expect(readYear(s, s.signal, "2028")).rejects.toThrow();
  await expect(readYear(s, AbortSignal.abort())).rejects.toThrow();
  expect(api).toHaveBeenCalledTimes(2);
});
it("discovers the owner year, retries and keeps it pinned at New Year until This year", async () => {
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2027-12-31T23:59:59Z"));
  const api = vi.fn<typeof fetch>(async () => Response.json(year)).mockRejectedValueOnce(Error());
  vi.stubGlobal("fetch", api);
  const client = testQueryClient();
  const { result } = renderHook(() => useYear(s), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await waitFor(() => expect(result.current.error).toBe(true));
  await act(async () => {
    await result.current.retry();
  });
  await waitFor(() => expect(result.current.selected).toBe("2027"));
  expect(yearOptions(s, "2027").staleTime).toBe(60000);
  expect(rollover(year, Date.now())).toBe(2000);
  clock.mockReturnValue(Date.parse("2028-01-01T00:00:01Z"));
  const today = "2028-01-01";
  api.mockResolvedValueOnce(Response.json({ ...year, today }));
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  await waitFor(() => expect(result.current.plan?.today).toBe(today));
  expect(result.current.selected).toBe("2027");
  expect(api.mock.calls.at(-1)?.[0]).toBe("/api/planner/milestones?year=2027");
  let late: ((response: Response) => void) | undefined;
  api.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        late = resolve;
      }),
  );
  act(() => result.current.select("2026"));
  await waitFor(() => expect(late).toBeDefined());
  api.mockResolvedValueOnce(Response.json({ ...year, today, year: "2028" }));
  act(() => result.current.select());
  await waitFor(() => expect(result.current.selected).toBe("2028"));
  await act(async () => late?.(Response.json({ ...year, year: "2026" })));
  expect(result.current.plan?.year).toBe("2028");
});
it("refreshes only affected years, preserving a confirmed move when the source refresh fails", async () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2027-12-31T12:00:00Z"));
  const client = testQueryClient();
  const id = crypto.randomUUID();
  const item = {
    id,
    year: "2027",
    revision: 1,
    title: "Run",
    targetDate: null,
    done: false,
    notes: "",
    tagIds: ["550e8400-e29b-41d4-a716-446655440000"],
  };
  const source = yearOptions(s, "2027").queryKey;
  const destination = yearOptions(s, "2028").queryKey;
  client.setQueryData(source, { ...year, milestones: [item] });
  client.setQueryData(destination, { ...year, year: "2028" });
  const other = [
    datedOptions(s, monday).queryKey,
    [...s.key, "tags"],
    [...s.key, "habits"],
    yearOptions(s, "2026").queryKey,
  ];
  other.forEach((key) => client.setQueryData(key, {}));
  const api = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ revision: 2 }))
    .mockRejectedValueOnce(Error());
  vi.stubGlobal("fetch", api);
  const { result } = renderHook(
    () => ({ save: useMilestoneSave(s, "2027"), view: useYear(s, "2027") }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await act(async () =>
    result.current.save.mutate({
      id,
      value: { year: "2028", revision: 1, title: "Run", targetDate: null, done: false, notes: "" },
    }),
  );
  await waitFor(() => expect(result.current.save.isSuccess).toBe(true));
  expect(result.current.view.error).toBe(true);
  expect(result.current.view.plan?.milestones).toEqual([]);
  // The move left the tags out, so the confirmed selection is what the destination shows.
  expect(client.getQueryData(destination)?.milestones).toMatchObject([
    { id, revision: 2, tagIds: ["550e8400-e29b-41d4-a716-446655440000"] },
  ]);
  expect(client.getQueryState(destination)?.isInvalidated).toBe(true);
  for (const key of other) expect(client.getQueryState(key)?.isInvalidated).toBe(false);
});
