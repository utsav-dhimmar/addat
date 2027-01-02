import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { RouterProvider } from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { weekDates } from "@repo/domain/iso-week";
import { observeAuth, signInWithGoogle, signOutOfGoogle } from "@/features/auth/auth-client";
import { AuthAccessError, verifySession } from "@/features/auth/session-query";
import { authObserver, owner } from "./auth-harness";
import { createTestRouter, deferred, renderWithQuery, testQueryClient } from "./test-utils";

vi.mock("@/features/auth/auth-client", async (original) => ({
  ...(await original<typeof import("@/features/auth/auth-client")>()),
  observeAuth: vi.fn(),
  signInWithGoogle: vi.fn(),
  signOutOfGoogle: vi.fn(),
}));

vi.mock("@/features/auth/session-query", async (original) => ({
  ...(await original<typeof import("@/features/auth/session-query")>()),
  verifySession: vi.fn(),
}));

vi.mock("@/features/auth/sign-out", { spy: true });

let auth: ReturnType<typeof authObserver>;
const fetchMock = vi.fn<typeof fetch>();

async function open(path: string) {
  const router = createTestRouter(path);
  const client = testQueryClient();
  await router.load();
  renderWithQuery(<RouterProvider router={router} />, client);
  return { client, router };
}

beforeEach(() => {
  auth = authObserver();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe("protected layout gate", () => {
  it.each(["/about", "/unknown"])(
    "clears private state on exit to %s and rechecks on Back",
    async (path) => {
      vi.mocked(verifySession).mockResolvedValue({ uid: owner.uid });
      const { client, router } = await open("/planner");
      act(() => auth.emit(owner));
      await screen.findByText("Signed in as owner");
      await act(async () => router.history.push(path));
      await screen.findByRole("heading", { name: /about|page not found/i });
      expect(client.getQueriesData({ queryKey: ["planner-session", owner.uid] })).toEqual([]);
      expect(signOutOfGoogle).not.toHaveBeenCalled();
      await act(async () => router.history.back());
      await screen.findByText(/checking your session/i);
      act(() => auth.emit(owner));
      await screen.findByText("Signed in as owner");
      expect(verifySession).toHaveBeenCalledTimes(2);
    },
  );
  it("ignores obsolete verification after a replacement", async () => {
    let rejectOld: ((error: Error) => void) | undefined;
    vi.mocked(verifySession)
      .mockReturnValueOnce(
        new Promise((_, reject) => {
          rejectOld = reject;
        }),
      )
      .mockResolvedValue({ uid: "new" });
    await open("/planner");
    act(() => auth.emit(owner));
    await waitFor(() => expect(verifySession).toHaveBeenCalledOnce());
    act(() => auth.emit({ ...owner, uid: "new" }));
    await screen.findByText("Signed in as new");
    await act(async () => rejectOld?.(new AuthAccessError(403)));
    expect(screen.getByText("Signed in as new")).toBeInTheDocument();
  });
  it("shows a loading state until the API verifies the restored user", async () => {
    let resolveSession: ((value: { uid: string }) => void) | undefined;
    vi.mocked(verifySession).mockReturnValue(
      new Promise((resolve) => {
        resolveSession = resolve;
      }),
    );
    await open("/planner");
    expect(screen.getByText(/checking your session/i)).toBeInTheDocument();
    act(() => auth.emit(owner));
    await waitFor(() => expect(verifySession).toHaveBeenCalledOnce());
    expect(fetchMock).not.toHaveBeenCalled();
    resolveSession?.({ uid: "owner" });
    expect(await screen.findByRole("heading", { name: "Planner" })).toBeInTheDocument();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
  });

  it("rechecks a same-account popup when Firebase sends no new notification", async () => {
    vi.mocked(verifySession)
      .mockRejectedValueOnce(new AuthAccessError(401))
      .mockResolvedValueOnce({ uid: owner.uid });
    vi.mocked(signInWithGoogle).mockResolvedValueOnce(owner);
    await open("/planner");
    act(() => auth.emit(owner));
    fireEvent.click(await screen.findByRole("button", { name: "Sign in with Google" }));
    await screen.findByText("Signed in as owner");
    expect(verifySession).toHaveBeenCalledTimes(2);
  });
  it("offers sign-in anonymously and reports a popup failure", async () => {
    vi.mocked(signInWithGoogle).mockRejectedValue(new Error("popup closed"));
    await open("/planner");
    act(() => auth.emit(null));
    fireEvent.click(await screen.findByRole("button", { name: "Sign in with Google" }));
    expect(await screen.findByText(/Sign-in was cancelled/)).toBeInTheDocument();
    expect(signInWithGoogle).toHaveBeenCalledOnce();
  });

  it("shows denial for a disallowed account and signs out", async () => {
    vi.mocked(verifySession).mockRejectedValue(new AuthAccessError(403));
    vi.mocked(signOutOfGoogle).mockResolvedValue();
    await open("/planner");
    act(() => auth.emit(owner));
    expect(await screen.findByText(/does not have access/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(signOutOfGoogle).toHaveBeenCalledOnce());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts with a fresh bearer token before signing out locally", async () => {
    const signOutResponse = deferred<Response>();
    let token = "earlier-token";
    vi.mocked(verifySession).mockResolvedValue({ uid: owner.uid });
    vi.mocked(signOutOfGoogle).mockResolvedValue();
    fetchMock.mockImplementation(async (url) =>
      url === "/api/auth/sign-out" ? signOutResponse.promise : Response.json([]),
    );
    await open("/tags");
    act(() => auth.emit({ ...owner, getIdToken: async () => token }));
    const button = await screen.findByRole("button", { name: "Sign out" });
    token = "fresh-token";
    fireEvent.click(button);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/auth/sign-out",
        expect.objectContaining({
          method: "POST",
          headers: { Authorization: "Bearer fresh-token" },
        }),
      ),
    );
    expect(signOutOfGoogle).not.toHaveBeenCalled();
    signOutResponse.resolve(new Response(null, { status: 204 }));
    await screen.findByRole("button", { name: "Sign in with Google" });
    expect(signOutOfGoogle).toHaveBeenCalledOnce();
  });

  it("signs out locally and keeps the notice when the server call fails", async () => {
    vi.mocked(verifySession).mockResolvedValue({ uid: owner.uid });
    vi.mocked(signOutOfGoogle).mockResolvedValue();
    fetchMock.mockImplementation(async (url) =>
      url === "/api/auth/sign-out" ? new Response(null, { status: 503 }) : Response.json([]),
    );
    await open("/tags");
    act(() => auth.emit(owner));
    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /other sessions may still be signed in/i,
    );
    expect(signOutOfGoogle).toHaveBeenCalledOnce();
    act(() => auth.emit(null));
    expect(screen.getByRole("alert")).toHaveTextContent(/other sessions may still be signed in/i);
  });

  it("signs out locally after five seconds even if token acquisition is still pending", async () => {
    vi.mocked(verifySession).mockResolvedValue({ uid: owner.uid });
    vi.mocked(signOutOfGoogle).mockResolvedValue();
    fetchMock.mockResolvedValue(Response.json([]));
    const token = deferred<string>();
    await open("/tags");
    act(() => auth.emit({ ...owner, getIdToken: () => token.promise }));
    const button = await screen.findByRole("button", { name: "Sign out" });
    vi.useFakeTimers();
    try {
      fireEvent.click(button);
      await act(async () => vi.advanceTimersByTimeAsync(4999));
      expect(signOutOfGoogle).not.toHaveBeenCalled();
      await act(async () => vi.advanceTimersByTimeAsync(1));
      expect(signOutOfGoogle).toHaveBeenCalledOnce();
      expect(screen.getByRole("alert")).toHaveTextContent(/other sessions may still be signed in/i);
    } finally {
      vi.useRealTimers();
    }
    await act(async () => token.resolve("late-token"));
    expect(fetchMock).not.toHaveBeenCalledWith("/api/auth/sign-out", expect.anything());
  });

  it("keeps the retry message when local sign-out fails after server sign-out", async () => {
    vi.mocked(verifySession).mockResolvedValue({ uid: owner.uid });
    vi.mocked(signOutOfGoogle).mockRejectedValue(new Error("Firebase client unavailable"));
    fetchMock.mockImplementation(async (url) =>
      url === "/api/auth/sign-out" ? new Response(null, { status: 204 }) : Response.json([]),
    );
    await open("/tags");
    act(() => auth.emit(owner));
    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not sign out. Please retry.");
  });

  it("leaves a replacement observation alone when an earlier sign-out finishes", async () => {
    const signOutResponse = deferred<Response>();
    vi.mocked(verifySession).mockImplementation(async (user) => ({ uid: user.uid }));
    fetchMock.mockImplementation(async (url) =>
      url === "/api/auth/sign-out" ? signOutResponse.promise : Response.json([]),
    );
    await open("/tags");
    act(() => auth.emit(owner));
    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/api/auth/sign-out", expect.anything()),
    );
    act(() => auth.emit({ ...owner, uid: "replacement" }));
    signOutResponse.resolve(new Response(null, { status: 204 }));
    expect(await screen.findByText("Signed in as replacement")).toBeInTheDocument();
    expect(signOutOfGoogle).not.toHaveBeenCalled();
  });

  it("connects a 401 and a service failure to sign-in states", async () => {
    vi.mocked(verifySession)
      .mockRejectedValueOnce(new AuthAccessError(401))
      .mockRejectedValueOnce(new Error("offline"));
    await open("/planner");
    act(() => auth.emit(owner));
    expect(await screen.findByText(/session expired/i)).toBeInTheDocument();
    act(() => auth.emit(owner));
    expect(await screen.findByText(/could not verify your session/i)).toBeInTheDocument();
  });

  it("keeps one verification while moving between protected siblings", async () => {
    vi.mocked(verifySession).mockResolvedValue({ uid: "owner", email: "owner@example.com" });
    fetchMock
      .mockResolvedValueOnce(
        Response.json({
          today: "2026-12-07",
          timeZone: "Asia/Kolkata",
          habits: [],
          todayEntries: [],
        }),
      )
      .mockResolvedValueOnce(Response.json([]));
    const { router } = await open("/habits");
    act(() => auth.emit(owner));
    expect(await screen.findByRole("heading", { name: "Habits" })).toBeInTheDocument();
    expect(verifySession).toHaveBeenCalledOnce();

    await act(async () => router.navigate({ to: "/tags" }));
    expect(await screen.findByRole("heading", { name: "Tags" })).toBeInTheDocument();
    await act(async () => router.navigate({ to: "/planner" }));
    expect(await screen.findByText("Signed in as owner@example.com")).toBeInTheDocument();
    expect(verifySession).toHaveBeenCalledOnce();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
  });

  it("reuses fresh Planner discovery and dated reads across protected navigation", async () => {
    vi.spyOn(Date, "now").mockReturnValue(Date.parse("2027-01-03T12:00:00Z"));
    vi.mocked(verifySession).mockResolvedValue({ uid: "owner" });
    const monday = "2026-12-28";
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
    const year = { year: "2027", today: "2027-01-03", timeZone: "UTC", milestones: [] };
    fetchMock.mockImplementation(async (url) => {
      const path = String(url);
      if (path === "/api/planner/week") return Response.json(plan);
      if (path === "/api/planner/milestones") return Response.json(year);
      if (path === "/api/habits")
        return Response.json({
          today: "2027-01-03",
          timeZone: "UTC",
          habits: [],
          todayEntries: [],
        });
      if (path === "/api/tags") return Response.json([]);
      throw new Error(`Unexpected request: ${path}`);
    });
    const { router } = await open("/planner");
    act(() => auth.emit(owner));
    expect(await screen.findByText("2026-W53")).toBeInTheDocument();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: "Year" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Year" })).toHaveAttribute("aria-pressed", "true"),
    );

    await act(async () => router.navigate({ to: "/habits" }));
    expect(await screen.findByRole("heading", { name: "Habits" })).toBeInTheDocument();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
    await act(async () => router.navigate({ to: "/tags" }));
    expect(await screen.findByRole("heading", { name: "Tags" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(4);

    await act(async () => router.navigate({ to: "/planner" }));
    expect(await screen.findByText("2026-W53")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Year" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Year" })).toHaveAttribute("aria-pressed", "true"),
    );
    expect(await screen.findByText("2027")).toBeInTheDocument();

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(verifySession).toHaveBeenCalledOnce();
    const paths = fetchMock.mock.calls.map(([url]) => String(url));
    expect(paths.filter((path) => path === "/api/planner/week")).toHaveLength(1);
    expect(paths.filter((path) => path === "/api/planner/milestones")).toHaveLength(1);
    expect(paths.filter((path) => path === "/api/habits")).toHaveLength(1);
    expect(paths.filter((path) => path === "/api/tags")).toHaveLength(1);
    expect(paths.some((path) => path.includes("?date=") || path.includes("?year="))).toBe(false);
  });

  it("does not request private data on direct entry or link focus before verification", async () => {
    await open("/habits");
    expect(screen.getByText(/checking your session/i)).toBeInTheDocument();
    fireEvent.pointerEnter(screen.getByRole("link", { name: /^tags$/i }));
    fireEvent.focus(screen.getByRole("link", { name: /^tags$/i }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(verifySession).not.toHaveBeenCalled();
  });

  it("does not observe Firebase on public routes", async () => {
    await open("/about");
    expect(await screen.findByRole("heading", { name: "About" })).toBeInTheDocument();
    expect(vi.mocked(observeAuth)).not.toHaveBeenCalled();
  });
});

it("discards a late week after the owner leaves Planner", async () => {
  vi.mocked(verifySession).mockResolvedValue({ uid: owner.uid });
  let resolve: ((r: Response) => void) | undefined;
  fetchMock.mockImplementationOnce(
    () =>
      new Promise<Response>((r) => {
        resolve = r;
      }),
  );
  const { router, client } = await open("/planner");
  act(() => auth.emit(owner));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
  const signal = fetchMock.mock.calls[0]?.[1]?.signal;
  await act(async () => {
    await router.navigate({ to: "/about" });
  });
  expect(signal?.aborted).toBe(true);
  await act(async () => resolve?.(Response.json({ focus: "Late" })));
  expect(client.getQueriesData({ queryKey: ["planner-session", owner.uid] })).toEqual([]);
  expect(screen.queryByText("Late")).toBeNull();
});
