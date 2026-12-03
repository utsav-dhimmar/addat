import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlannerPage } from "../src/pages/planner-page";
import {
  AuthAccessError,
  observeAuth,
  signInWithGoogle,
  signOutOfGoogle,
  verifySession,
} from "../src/auth/auth-client";
import type { AuthUser } from "../src/auth/auth-client";
import { renderWithQuery } from "./render-with-query";

vi.mock("../src/auth/auth-client", async (importOriginal) => {
  const original = await importOriginal<typeof import("../src/auth/auth-client")>();
  return {
    ...original,
    observeAuth: vi.fn(),
    signInWithGoogle: vi.fn(),
    signOutOfGoogle: vi.fn(),
    verifySession: vi.fn(),
  };
});

let listener: ((user: AuthUser | null) => void) | undefined;
const owner = { uid: "owner", getIdToken: vi.fn(async () => "token") };

function deferred<T>() {
  let resolve: ((value: T) => void) | undefined;
  const promise = new Promise<T>((complete) => {
    resolve = complete;
  });
  if (!resolve) throw new Error("Promise executor did not run");
  return { promise, resolve };
}

beforeEach(() => {
  vi.clearAllMocks();
  listener = undefined;
  vi.mocked(observeAuth).mockImplementation((onUser) => {
    listener = onUser;
    return () => undefined;
  });
});

afterEach(() => cleanup());

describe("planner access", () => {
  it("shows a loading state until the API verifies the restored user", async () => {
    let resolveSession: ((value: { uid: string; email: string }) => void) | undefined;
    vi.mocked(verifySession).mockReturnValue(
      new Promise((resolve) => {
        resolveSession = resolve;
      }),
    );
    renderWithQuery(<PlannerPage />);
    expect(screen.getByText(/Checking access/)).toBeInTheDocument();
    expect(
      screen.queryByText("Your planner is ready for future features."),
    ).not.toBeInTheDocument();
    listener?.(owner);
    expect(
      screen.queryByText("Your planner is ready for future features."),
    ).not.toBeInTheDocument();
    await waitFor(() => expect(verifySession).toHaveBeenCalledOnce());
    resolveSession?.({ uid: "owner", email: "owner@example.com" });
    expect(
      await screen.findByText("Your planner is ready for future features."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  });

  it("offers Google sign-in when anonymous and reports a popup failure", async () => {
    vi.mocked(signInWithGoogle).mockRejectedValue(new Error("popup closed"));
    renderWithQuery(<PlannerPage />);
    listener?.(null);
    fireEvent.click(await screen.findByRole("button", { name: "Sign in with Google" }));
    expect(await screen.findByText(/Sign-in was cancelled/)).toBeInTheDocument();
    expect(signInWithGoogle).toHaveBeenCalledOnce();
  });

  it("signs in successfully and shows the verified account", async () => {
    vi.mocked(signInWithGoogle).mockResolvedValue();
    vi.mocked(verifySession).mockResolvedValue({ uid: "owner", email: "owner@example.com" });
    renderWithQuery(<PlannerPage />);
    listener?.(null);
    fireEvent.click(await screen.findByRole("button", { name: "Sign in with Google" }));
    await waitFor(() => expect(signInWithGoogle).toHaveBeenCalledOnce());
    listener?.(owner);
    expect(await screen.findByText("Signed in as owner@example.com")).toBeInTheDocument();
  });

  it("shows access denied for a disallowed user and signs out", async () => {
    vi.mocked(verifySession).mockRejectedValue(new AuthAccessError(403));
    vi.mocked(signOutOfGoogle).mockResolvedValue();
    renderWithQuery(<PlannerPage />);
    listener?.(owner);
    expect(
      await screen.findByText("This Google account cannot access the planner."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Your planner is ready for future features."),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(signOutOfGoogle).toHaveBeenCalledOnce());
    expect(screen.getByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
  });

  it("returns to sign-in on a 401 and shows a service error on network failure", async () => {
    vi.mocked(verifySession)
      .mockRejectedValueOnce(new AuthAccessError(401))
      .mockRejectedValueOnce(new Error("offline"));
    renderWithQuery(<PlannerPage />);
    listener?.(owner);
    expect(await screen.findByText(/Your session expired/)).toBeInTheDocument();
    listener?.(owner);
    expect(await screen.findByText(/Could not verify your session/)).toBeInTheDocument();
  });

  it("discards an old account's session when Firebase changes users", async () => {
    let resolveOldSession: ((session: { uid: string }) => void) | undefined;
    vi.mocked(verifySession)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveOldSession = resolve;
          }),
      )
      .mockRejectedValueOnce(new AuthAccessError(403));
    renderWithQuery(<PlannerPage />);
    act(() => listener?.(owner));
    await waitFor(() => expect(verifySession).toHaveBeenCalledOnce());
    const signal = vi.mocked(verifySession).mock.calls[0]?.[1];

    act(() => listener?.({ ...owner, uid: "other" }));
    expect(await screen.findByText(/this Google account cannot access/i)).toBeInTheDocument();
    expect(signal?.aborted).toBe(true);

    await act(async () => resolveOldSession?.({ uid: "owner" }));
    expect(screen.queryByText(/your planner is ready/i)).not.toBeInTheDocument();
    expect(screen.getByText(/this Google account cannot access/i)).toBeInTheDocument();
  });

  it("aborts pending verification when sign-out starts", async () => {
    const client = new QueryClient();
    const verification = deferred<{ uid: string }>();
    const signOut = deferred<void>();
    vi.mocked(verifySession)
      .mockResolvedValueOnce({ uid: "owner" })
      .mockReturnValueOnce(verification.promise);
    vi.mocked(signOutOfGoogle).mockReturnValueOnce(signOut.promise);

    renderWithQuery(<PlannerPage />, client);
    act(() => listener?.(owner));
    const button = await screen.findByRole("button", { name: "Sign out" });
    void client.refetchQueries({ queryKey: ["planner-session", owner.uid] });
    await waitFor(() => expect(verifySession).toHaveBeenCalledTimes(2));
    const signal = vi.mocked(verifySession).mock.calls[1]?.[1];

    fireEvent.click(button);
    expect(signal?.aborted).toBe(true);
    await act(async () => verification.resolve({ uid: "owner" }));
    expect(screen.getByText(/checking access/i)).toBeInTheDocument();
    expect(screen.queryByText(/your planner is ready/i)).not.toBeInTheDocument();
    await act(async () => signOut.resolve());
    expect(screen.getByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
    expect(client.getQueriesData({ queryKey: ["planner-session", owner.uid] })).toEqual([]);
  });

  it("verifies the same UID again after remount and discards the old result", async () => {
    const client = new QueryClient();
    const verification = deferred<{ uid: string }>();
    vi.mocked(verifySession)
      .mockReturnValueOnce(verification.promise)
      .mockRejectedValueOnce(new AuthAccessError(403));

    const page = renderWithQuery(<PlannerPage />, client);
    act(() => listener?.(owner));
    await waitFor(() => expect(verifySession).toHaveBeenCalledOnce());
    const signal = vi.mocked(verifySession).mock.calls[0]?.[1];
    page.unmount();
    expect(signal?.aborted).toBe(true);

    renderWithQuery(<PlannerPage />, client);
    act(() => listener?.(owner));
    expect(await screen.findByText(/this Google account cannot access/i)).toBeInTheDocument();
    expect(verifySession).toHaveBeenCalledTimes(2);

    await act(async () => verification.resolve({ uid: "owner" }));
    expect(screen.queryByText(/your planner is ready/i)).not.toBeInTheDocument();
  });
});
