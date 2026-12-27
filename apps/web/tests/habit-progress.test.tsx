import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps, ReactNode } from "react";
import type { HabitSummary, SavedHabitEntry } from "@repo/schemas/habit";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { HabitHistory } from "@/features/habits/habit-history";
import { HabitProgress } from "@/features/habits/habit-progress";
import { habitTodayKey } from "@/features/habits/habit-queries";
import {
  chooseOption,
  deferred,
  searchHabit,
  stubFeatureFetch,
  testQueryClient,
} from "./test-utils";

const renderHeatmap = vi.hoisted(() => vi.fn());
vi.mock("@/features/habits/habit-heatmap", async (original) => {
  const { default: Heatmap } = await original<typeof import("@/features/habits/habit-heatmap")>();
  return {
    default: function HeatmapPresentation(props: ComponentProps<typeof Heatmap>) {
      renderHeatmap();
      return <Heatmap {...props} />;
    },
  };
});

const id = "550e8400-e29b-41d4-a716-446655440000";
const secondId = "550e8400-e29b-41d4-a716-446655440001";
const today = "2026-12-07";
const walk: HabitSummary = {
  id,
  name: "Walk",
  startDate: "2024-03-01",
  archivedDate: null,
  tagIds: [],
  tagRevision: 0,
  type: "quantity",
  target: 5000,
  pendingTarget: null,
};
const session: VerifiedSession = {
  user: { uid: "owner", getIdToken: async () => "token" },
  session: { uid: "owner" },
  key: ["planner-session", "owner", 7],
  signal: new AbortController().signal,
  getIdToken: async () => "token",
};
const fetchApi = vi.fn<typeof fetch>();
let now = 0;

beforeEach(() => {
  stubFeatureFetch(fetchApi);
  // The device clock stays under test control, as the owner date stays with the API.
  vi.spyOn(Date, "now").mockImplementation(() => now);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchApi.mockReset();
  renderHeatmap.mockReset();
});

/** Puts the clock at noon UTC on an API date. */
function at(date: string) {
  now = Date.parse(`${date}T12:00:00Z`);
}

/** A saved quantity day, scored against the target in effect on its date. */
function entry(date: string, value: number, target = 5000): SavedHabitEntry {
  return { habitId: id, date, type: "quantity", value, target, complete: value >= target };
}

function previousDay(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

/** Consecutive complete days ending on `last`. */
function runEnding(last: string, count: number): SavedHabitEntry[] {
  const dates: string[] = [];
  for (let date = last; dates.length < count; date = previousDay(date)) dates.unshift(date);
  return dates.map((date) => entry(date, 5000));
}

/** Serves one habit's history from fixed data, narrowed to the range each read asks for. */
function replies(entries: SavedHabitEntry[]) {
  return async (input: Parameters<typeof fetch>[0]) => {
    const range = new URL(String(input), "https://addat.invalid").searchParams;
    return Response.json({
      entries: entries.filter(
        (saved) => (range.get("from") ?? "") <= saved.date && saved.date <= (range.get("to") ?? ""),
      ),
    });
  };
}

/** A render wrapper, so a rerender keeps the same provider and component instances. */
function queryWrapper(client: ReturnType<typeof testQueryClient>) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

/**
 * Renders the section as History does once the board has confirmed the habit
 * list for `date`. `expand` opens it; `advance` moves the API's date on without
 * remounting, exactly as the board updating its list would.
 */
function open(habit: HabitSummary = walk, date = today) {
  at(date);
  const client = testQueryClient();
  client.setQueryData(habitTodayKey(session), {
    today: date,
    timeZone: "UTC",
    habits: [habit],
    todayEntries: [],
  });
  const section = (next: string) => <HabitProgress habit={habit} today={next} session={session} />;
  const view = render(section(date), { wrapper: queryWrapper(client) });
  return {
    expand: () => fireEvent.click(screen.getByRole("button", { name: "Streaks and heatmap" })),
    advance: (next: string) => {
      at(next);
      return view.rerender(section(next));
    },
  };
}

/**
 * Renders History alone, as the board does once the habit list has answered
 * for today: that confirmed list is already in the cache.
 */
function openHistory(habits: HabitSummary[]) {
  at(today);
  const client = testQueryClient();
  client.setQueryData(habitTodayKey(session), { today, timeZone: "UTC", habits, todayEntries: [] });
  return render(<HabitHistory habits={habits} today={today} session={session} />, {
    wrapper: queryWrapper(client),
  });
}

/** The calendar cell of one date. Its spoken name carries everything a user can inspect. */
function cell(date: string) {
  const node = screen.getByRole("grid").querySelector<HTMLElement>(`[data-date="${date}"]`);
  if (!node) throw new Error(`No cell for ${date}`);
  return node;
}

function figure(label: string) {
  return within(screen.getByRole("group", { name: label }));
}

function details() {
  return within(screen.getByRole("group", { name: "Day details" }));
}

const loaded = () => screen.findByRole("grid", {}, { timeout: 3000 });

/** The section's toggle, wherever History shows it. */
const sectionToggle = () => screen.getByRole("button", { name: "Streaks and heatmap" });

/** Presses one key on the calendar grid. */
const press = (name: string) => fireEvent.keyDown(screen.getByRole("grid"), { key: name });

/** History as the board shows it. */
const historyRegion = () => within(screen.getByRole("region", { name: "Habit history" }));

/** Every request so far, in order. */
const requests = () => fetchApi.mock.calls.map(([input]) => String(input));

describe("Streaks and heatmap section", () => {
  it("is collapsed and reads nothing until expanded", () => {
    fetchApi.mockImplementation(replies([]));
    open();
    const toggle = screen.getByRole("button", { name: "Streaks and heatmap" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).not.toHaveAttribute("aria-controls");
    expect(screen.queryByRole("grid")).toBeNull();
    expect(fetchApi).not.toHaveBeenCalled();
    expect(renderHeatmap).not.toHaveBeenCalled();
  });

  it("starts the lifetime read during the heatmap load and reuses its result", async () => {
    const download = deferred<void>();
    const read = deferred<Response>();
    renderHeatmap.mockImplementation(() => {
      throw download.promise;
    });
    fetchApi.mockReturnValue(read.promise);
    open().expand();
    expect(await screen.findByText("Loading progress…")).toHaveAttribute("role", "status");
    await waitFor(() => expect(renderHeatmap).toHaveBeenCalled());
    await waitFor(() =>
      expect(requests()).toEqual([`/api/habits/${id}/entries?from=2024-03-01&to=${today}`]),
    );
    await act(async () => read.resolve(Response.json({ entries: [] })));
    expect(await screen.findByText("Loading heatmap…")).toHaveAttribute("role", "status");
    fireEvent.click(sectionToggle());
    renderHeatmap.mockReset();
    await act(async () => download.resolve());
    expect(screen.queryByRole("grid")).toBeNull();
    fireEvent.click(sectionToggle());
    await loaded();
    expect(fetchApi).toHaveBeenCalledTimes(1);
  });

  it("reads only the selected habit's lifetime history on expansion", async () => {
    fetchApi.mockImplementation(replies([entry("2026-12-06", 5000), entry("2026-12-07", 5000)]));
    open().expand();
    await loaded();
    expect(fetchApi).toHaveBeenCalledTimes(1);
    expect(fetchApi.mock.calls[0]?.[0]).toBe(
      `/api/habits/${id}/entries?from=2024-03-01&to=2026-12-07`,
    );
    const panelId = screen
      .getByRole("button", { name: "Streaks and heatmap" })
      .getAttribute("aria-controls");
    expect(panelId && document.getElementById(panelId)).toContainElement(screen.getByRole("grid"));
    expect(figure("Current streak").getByText("2")).toBeInTheDocument();
    expect(figure("Longest streak").getByText("2")).toBeInTheDocument();
  });

  it("reuses a fresh result when reopened within 60 seconds and rereads after it", async () => {
    fetchApi.mockImplementation(replies([]));
    open().expand();
    await loaded();
    fireEvent.click(sectionToggle());
    expect(screen.queryByRole("grid")).toBeNull();
    now += 30_000;
    fireEvent.click(sectionToggle());
    await loaded();
    expect(fetchApi).toHaveBeenCalledTimes(1);
    fireEvent.click(sectionToggle());
    now += 30_000;
    fireEvent.click(sectionToggle());
    await screen.findByRole("grid");
    expect(fetchApi).toHaveBeenCalledTimes(2);
  });

  it("keeps yesterday's run while today is open", async () => {
    fetchApi.mockImplementation(replies(runEnding("2026-12-06", 7)));
    open().expand();
    await loaded();
    expect(figure("Current streak").getByText("7")).toBeInTheDocument();
    expect(figure("Longest streak").getByText("7")).toBeInTheDocument();
  });

  it("counts an empty history as zero rather than as unavailable", async () => {
    fetchApi.mockImplementation(replies([]));
    open().expand();
    await loaded();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(figure("Current streak").getByText("0")).toBeInTheDocument();
    expect(figure("Longest streak").getByText("0")).toBeInTheDocument();
    expect(figure("Current streak").getByText("days")).toBeInTheDocument();
  });

  it("shows a final streak for an archived habit and reads only through its archive date", async () => {
    const archived: HabitSummary = { ...walk, archivedDate: "2026-12-05" };
    fetchApi.mockImplementation(replies([entry("2026-12-04", 5000), entry("2026-12-05", 4500)]));
    open(archived, "2026-12-20").expand();
    await loaded();
    expect(fetchApi.mock.calls[0]?.[0]).toBe(
      `/api/habits/${id}/entries?from=2024-03-01&to=2026-12-05`,
    );
    expect(figure("Final streak").getByText("0")).toBeInTheDocument();
    expect(figure("Longest streak").getByText("1")).toBeInTheDocument();
    expect(figure("Longest streak").getByText("day")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Current streak" })).toBeNull();
  });

  it("indicates loading without treating it as an empty history", async () => {
    let respond: ((response: Response) => void) | undefined;
    fetchApi.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        respond = resolve;
      }),
    );
    open().expand();
    expect(await screen.findByRole("status")).toHaveTextContent("Loading progress");
    expect(screen.queryByRole("group", { name: "Current streak" })).toBeNull();
    await act(async () => respond?.(Response.json({ entries: [] })));
    expect(await screen.findByRole("group", { name: "Current streak" })).toBeInTheDocument();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("offers a retry after a failed read instead of showing counts", async () => {
    fetchApi
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ entries: [entry("2026-12-06", 5000)] }));
    open().expand();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load progress");
    expect(screen.queryByRole("group", { name: "Current streak" })).toBeNull();
    expect(screen.queryByRole("grid")).toBeNull();
    fireEvent.click(within(alert).getByRole("button", { name: "Retry progress" }));
    expect(await screen.findByRole("group", { name: "Current streak" })).toBeInTheDocument();
    expect(fetchApi).toHaveBeenCalledTimes(2);
  });
});

describe("yearly heatmap", () => {
  it("lists every date of the year once beside weekday rows and a text legend", async () => {
    fetchApi.mockImplementation(replies([]));
    open().expand();
    await loaded();
    expect(screen.getByRole("grid", { name: "2026 calendar" })).toBeInTheDocument();
    expect(document.querySelectorAll("[data-date]")).toHaveLength(365);
    expect(screen.getAllByRole("rowheader").map((row) => row.textContent)).toEqual([
      "Mon",
      "Tue",
      "Wed",
      "Thu",
      "Fri",
      "Sat",
      "Sun",
    ]);
    expect(screen.getAllByRole("rowheader").map((row) => row.getAttribute("aria-label"))).toEqual([
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ]);
    const legend = within(screen.getByRole("list", { name: "Legend" }));
    expect(legend.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Complete",
      "Incomplete",
      "No entry",
      "Not tracked",
    ]);
  });

  it("defaults to the latest eligible year and offers only eligible years", async () => {
    fetchApi.mockImplementation(replies([]));
    open().expand();
    await loaded();
    const year = screen.getByLabelText("Year");
    expect(year).toHaveTextContent(/^2026$/);
    fireEvent.click(year);
    expect(
      within(await screen.findByRole("listbox"))
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["2026", "2025", "2024"]);
  });

  it("offers a single year to a habit born this year", async () => {
    fetchApi.mockImplementation(replies([]));
    open({ ...walk, startDate: "2026-12-01" }).expand();
    await loaded();
    expect(screen.getByRole("grid", { name: "2026 calendar" })).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Year"));
    expect(within(await screen.findByRole("listbox")).getAllByRole("option")).toHaveLength(1);
  });

  it("changes years without another read or a change to the lifetime counts", async () => {
    fetchApi.mockImplementation(
      replies([entry("2025-05-10", 5000), entry("2026-12-06", 5000), entry("2026-12-07", 4500)]),
    );
    open().expand();
    await loaded();
    await chooseOption(screen.getByLabelText("Year"), "2025");
    expect(screen.getByRole("grid", { name: "2025 calendar" })).toBeInTheDocument();
    expect(document.querySelectorAll("[data-date]")).toHaveLength(365);
    expect(figure("Longest streak").getByText("1")).toBeInTheDocument();
    expect(fetchApi).toHaveBeenCalledTimes(1);
    await chooseOption(screen.getByLabelText("Year"), "2024");
    expect(screen.getByRole("grid", { name: "2024 calendar" })).toBeInTheDocument();
    expect(document.querySelectorAll("[data-date]")).toHaveLength(366);
    expect(fetchApi).toHaveBeenCalledTimes(1);
  });

  it("keeps the confirmed date until the new year's history arrives", async () => {
    let respond: ((response: Response) => void) | undefined;
    fetchApi
      .mockResolvedValueOnce(Response.json({ entries: runEnding("2026-12-31", 3) }))
      .mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          respond = resolve;
        }),
      );
    const progress = open(walk, "2026-12-31");
    progress.expand();
    await loaded();
    progress.advance("2027-01-01");
    expect(screen.getByText("Refreshing progress…")).toBeInTheDocument();
    expect(cell("2026-12-31")).toHaveAttribute("aria-current", "date");
    expect(figure("Current streak").getByText("3")).toBeInTheDocument();

    await act(async () => respond?.(Response.json({ entries: runEnding("2027-01-01", 4) })));
    await screen.findByRole("grid", { name: "2027 calendar" });
    expect(cell("2027-01-01")).toHaveAttribute("data-state", "complete");
    expect(figure("Current streak").getByText("4")).toBeInTheDocument();
  });

  it("follows January 1 while on the latest year and keeps yesterday's run current", async () => {
    fetchApi.mockImplementation(replies(runEnding("2026-12-31", 3)));
    const progress = open(walk, "2026-12-31");
    progress.expand();
    await loaded();
    // Choosing the latest year by hand returns to following it.
    await chooseOption(screen.getByLabelText("Year"), "2025");
    await chooseOption(screen.getByLabelText("Year"), "2026");
    progress.advance("2027-01-01");
    await screen.findByRole("grid", { name: "2027 calendar" });
    expect(screen.getByLabelText("Year")).toHaveTextContent(/^2027$/);
    expect(figure("Current streak").getByText("3")).toBeInTheDocument();
    expect(cell("2027-01-01")).toHaveAttribute("aria-current", "date");
  });

  it("keeps an earlier year chosen on purpose across January 1", async () => {
    fetchApi.mockImplementation(replies([]));
    const progress = open(walk, "2026-12-31");
    progress.expand();
    await loaded();
    await chooseOption(screen.getByLabelText("Year"), "2025");
    progress.advance("2027-01-01");
    await screen.findByRole("grid", { name: "2025 calendar" });
    expect(screen.getByLabelText("Year")).toHaveTextContent(/^2025$/);
  });

  it("names each date with a status, its saved value and its own target", async () => {
    fetchApi.mockImplementation(
      replies([
        entry("2026-12-04", 4500, 5000),
        entry("2026-12-05", 4500, 4000),
        entry("2026-12-06", 0),
      ]),
    );
    open().expand();
    await loaded();
    expect(cell("2026-12-04")).toHaveAccessibleName(/2026: 4,500 \/ 5,000 · Incomplete$/);
    expect(cell("2026-12-05")).toHaveAccessibleName(/2026: 4,500 \/ 4,000 · Complete$/);
    // A recorded zero is an incomplete day, not a missing one.
    expect(cell("2026-12-06")).toHaveAccessibleName(/2026: 0 \/ 5,000 · Incomplete$/);
    expect(cell("2026-12-03")).toHaveAccessibleName(/2026: No entry$/);
    expect(cell("2026-12-08")).toHaveAccessibleName(/2026: Not tracked · in the future$/);
    expect(cell("2026-12-08").getAttribute("data-state")).toBe("ineligible");
  });

  it("explains dates before the start, after the archive and ahead of the archive", async () => {
    const archived: HabitSummary = { ...walk, startDate: "2026-06-15", archivedDate: "2026-12-05" };
    fetchApi.mockImplementation(replies([]));
    open(archived, "2026-12-20").expand();
    await loaded();
    expect(cell("2026-06-14")).toHaveAccessibleName(
      /2026: Not tracked · before this habit started$/,
    );
    expect(cell("2026-06-15").getAttribute("data-state")).toBe("missing");
    expect(cell("2026-12-05").getAttribute("data-state")).toBe("missing");
    expect(cell("2026-12-06")).toHaveAccessibleName(
      /2026: Not tracked · after this habit was archived$/,
    );
  });

  it("moves a single tab stop with the arrow keys and describes the focused day", async () => {
    fetchApi.mockImplementation(replies([]));
    open().expand();
    await loaded();
    const focused = (date: string) => expect(document.activeElement).toBe(cell(date));
    expect(cell(today)).toHaveAttribute("tabindex", "0");

    // December 6, 2026 is a Sunday and December 7 a Monday.
    press("ArrowUp");
    focused("2026-12-06");
    press("ArrowUp");
    focused("2026-12-05");
    press("ArrowLeft");
    focused("2026-11-28");
    press("ArrowDown");
    focused("2026-11-29");
    press("ArrowRight");
    focused("2026-12-06");
    press("Home");
    focused("2026-11-30");
    press("End");
    focused("2026-12-06");
    press("ArrowRight");
    focused("2026-12-13");
    expect(details().getByText(/13 December 2026|December 13, 2026/)).toBeInTheDocument();
    expect(details().getByText("Not tracked · in the future")).toBeInTheDocument();
    expect(cell("2026-12-13")).toHaveAttribute("tabindex", "0");
    expect(cell("2026-12-13")).toHaveAttribute("data-inspected", "true");
    expect(cell(today)).toHaveAttribute("tabindex", "-1");
    expect(document.querySelectorAll('[role="gridcell"][tabindex="0"]')).toHaveLength(1);
  });

  it("holds focus at the first and last dates of the year", async () => {
    fetchApi.mockImplementation(replies([]));
    open(walk, "2026-12-31").expand();
    await loaded();
    cell("2026-12-31").focus();
    press("ArrowRight");
    press("ArrowDown");
    press("End");
    expect(document.activeElement).toBe(cell("2026-12-31"));
    cleanup();
    open(walk, "2026-01-01").expand();
    await loaded();
    cell("2026-01-01").focus();
    press("ArrowLeft");
    press("ArrowUp");
    press("Home");
    expect(document.activeElement).toBe(cell("2026-01-01"));
  });

  it("inspects a day by pointer and by touch", async () => {
    fetchApi.mockImplementation(replies([entry("2026-12-02", 4500)]));
    open().expand();
    await loaded();
    expect(details().getByText("No entry")).toBeInTheDocument();
    expect(cell(today)).toHaveAttribute("data-inspected", "true");
    const recorded = cell("2026-12-02");
    fireEvent.pointerEnter(recorded);
    expect(details().getByText("4,500 / 5,000 · Incomplete")).toBeInTheDocument();
    expect(recorded).toHaveAttribute("data-inspected", "true");
    expect(cell(today)).not.toHaveAttribute("data-inspected");
    // A tap carries no hover; the click alone names the day.
    fireEvent.click(cell("2026-11-30"));
    expect(details().getByText("No entry")).toBeInTheDocument();
    expect(cell("2026-11-30")).toHaveAttribute("data-inspected", "true");
    expect(recorded).not.toHaveAttribute("data-inspected");
  });
});

describe("progress inside History", () => {
  const run: HabitSummary = { ...walk, id: secondId, name: "Run", startDate: "2026-06-01" };

  it("keeps the correction draft through heatmap failure and discards the view on a habit change", async () => {
    fetchApi.mockImplementation(replies([entry(today, 4500)]));
    const download = deferred<void>();
    renderHeatmap.mockImplementation(() => {
      throw download.promise;
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    openHistory([walk, run]);
    fireEvent.click(historyRegion().getByRole("button", { name: "Load history" }));
    const value = await historyRegion().findByLabelText("Value for Walk");
    fireEvent.change(value, { target: { value: "5000" } });
    fireEvent.click(sectionToggle());
    await screen.findByText("Loading heatmap…");
    renderHeatmap.mockImplementation(() => {
      throw new Error("Heatmap download failed");
    });
    await act(async () => download.resolve());
    expect(await screen.findByText("Could not load the heatmap.")).toHaveAttribute("role", "alert");
    fireEvent.click(sectionToggle());
    expect(value).toHaveValue(5000);
    expect(value).toBeEnabled();

    const secondDownload = deferred<void>();
    renderHeatmap.mockImplementation(() => {
      throw secondDownload.promise;
    });
    fireEvent.click(sectionToggle());
    await screen.findByText("Loading heatmap…");
    await searchHabit(historyRegion().getByLabelText("Habit"), run.name);
    renderHeatmap.mockReset();
    await act(async () => secondDownload.resolve());
    expect(sectionToggle()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("grid")).toBeNull();
  });

  it("covers the habit's whole lifetime whatever range the editor has loaded", async () => {
    fetchApi.mockImplementation(
      replies([...runEnding("2026-11-30", 9), entry("2026-12-01", 4500), entry(today, 5000)]),
    );
    openHistory([walk]);
    fireEvent.change(historyRegion().getByLabelText("From"), { target: { value: "2026-12-01" } });
    fireEvent.click(historyRegion().getByRole("button", { name: "Load history" }));
    await historyRegion().findByLabelText("Value for Walk");
    fireEvent.click(sectionToggle());
    await loaded();
    // The editor read one week; progress asked for everything since the start date.
    expect(requests()).toEqual([
      `/api/habits/${id}/entries?from=2026-12-01&to=${today}`,
      `/api/habits/${id}/entries?from=2024-03-01&to=${today}`,
    ]);
    // The editor keeps its week and only its entries, while the streaks reach back to November.
    expect(historyRegion().getByLabelText("From")).toHaveValue("2026-12-01");
    expect(historyRegion().getByLabelText("To")).toHaveValue(today);
    expect(historyRegion().getByLabelText("Entry date")).toHaveValue(today);
    expect(historyRegion().getAllByRole("button", { name: /5,000 \/ 5,000/ })).toHaveLength(1);
    expect(figure("Current streak").getByText("1")).toBeInTheDocument();
    expect(figure("Longest streak").getByText("9")).toBeInTheDocument();
  });

  it("reads the newly selected habit's own lifetime, starting from collapsed", async () => {
    fetchApi.mockImplementation(replies([]));
    openHistory([walk, run]);
    fireEvent.click(sectionToggle());
    await loaded();
    await searchHabit(historyRegion().getByLabelText("Habit"), run.name);
    // Progress belongs to the detail History keeps per habit, so it opens closed again.
    expect(sectionToggle()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("grid")).toBeNull();
    fireEvent.click(sectionToggle());
    await loaded();
    expect(requests()).toEqual([
      `/api/habits/${id}/entries?from=2024-03-01&to=${today}`,
      `/api/habits/${secondId}/entries?from=2026-06-01&to=${today}`,
    ]);
  });

  it("never shows the previous habit's result once the selection changes", async () => {
    let respond: ((response: Response) => void) | undefined;
    fetchApi.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        respond = resolve;
      }),
    );
    fetchApi.mockImplementation(replies([]));
    openHistory([walk, run]);
    fireEvent.click(sectionToggle());
    expect(await screen.findByRole("status")).toHaveTextContent("Loading progress");
    await searchHabit(historyRegion().getByLabelText("Habit"), run.name);
    fireEvent.click(sectionToggle());
    await loaded();
    await act(async () => respond?.(Response.json({ entries: runEnding("2026-12-06", 7) })));
    expect(fetchApi.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(figure("Current streak").getByText("0")).toBeInTheDocument();
    expect(figure("Longest streak").getByText("0")).toBeInTheDocument();
    expect(document.querySelectorAll('[role="gridcell"][data-state="complete"]')).toHaveLength(0);
  });

  it("leaves the loaded range and its draft alone when the year changes", async () => {
    fetchApi.mockImplementation(replies([entry("2025-05-10", 5000), entry(today, 4500)]));
    openHistory([walk]);
    fireEvent.change(historyRegion().getByLabelText("From"), { target: { value: today } });
    fireEvent.click(historyRegion().getByRole("button", { name: "Load history" }));
    const value = await historyRegion().findByLabelText("Value for Walk");
    fireEvent.change(value, { target: { value: "5000" } });
    fireEvent.click(sectionToggle());
    await loaded();
    await chooseOption(historyRegion().getByLabelText("Year"), "2025");
    expect(historyRegion().getByRole("grid", { name: "2025 calendar" })).toBeInTheDocument();
    expect(historyRegion().getByLabelText("From")).toHaveValue(today);
    expect(historyRegion().getByLabelText("To")).toHaveValue(today);
    expect(historyRegion().getByLabelText("Entry date")).toHaveValue(today);
    expect(historyRegion().getByLabelText("Value for Walk")).toHaveValue(5000);
    expect(fetchApi).toHaveBeenCalledTimes(2);
  });
});
