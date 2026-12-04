import { useCallback, useEffect, useRef, useState } from "react";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AuthAccessError,
  observeAuth,
  signInWithGoogle,
  signOutOfGoogle,
  verifySession,
} from "./auth-client";
import type { AuthUser } from "./auth-client";
import type { AuthSession } from "@repo/schemas/auth-session";

type SessionQueryKey = readonly ["planner-session", string, number];

type AuthState =
  | { state: "loading" }
  | { state: "signed-out"; message?: string }
  | { state: "error"; message: string }
  | { state: "user"; user: AuthUser; key: SessionQueryKey; signal: AbortSignal };

type View =
  | Exclude<AuthState, { state: "user" }>
  | { state: "denied" }
  | {
      state: "authorized";
      session: AuthSession;
      user: AuthUser;
      key: SessionQueryKey;
      signal: AbortSignal;
    };

let authObservation = 0;

export function usePlannerAuth() {
  const [auth, setAuth] = useState<AuthState>({ state: "loading" });
  const [action, setAction] = useState<"sign-in" | "sign-out" | null>(null);
  const queryClient = useQueryClient();

  const previousKey = useRef<SessionQueryKey | undefined>(undefined);
  const lifetime = useRef<AbortController | undefined>(undefined);
  const clearPreviousSession = useCallback(() => {
    lifetime.current?.abort();
    lifetime.current = undefined;
    if (previousKey.current) {
      queryClient.removeQueries({ queryKey: previousKey.current });
      previousKey.current = undefined;
    }
  }, [queryClient]);

  useEffect(() => {
    let active = true;

    const unsubscribe = observeAuth(
      (user) => {
        if (!active) return;
        clearPreviousSession();
        if (user) {
          const key: SessionQueryKey = ["planner-session", user.uid, ++authObservation];
          previousKey.current = key;
          lifetime.current = new AbortController();
          setAuth({ state: "user", user, key, signal: lifetime.current.signal });
        } else {
          setAuth({ state: "signed-out" });
        }
      },
      () => {
        if (!active) return;
        clearPreviousSession();
        setAuth({ state: "error", message: "Could not restore your session. Please retry." });
      },
    );

    return () => {
      active = false;
      unsubscribe();
      clearPreviousSession();
    };
  }, [clearPreviousSession]);

  const observation = auth.state === "user" && action !== "sign-out" ? auth : undefined;
  const session = useQuery({
    queryKey: observation?.key ?? ["planner-session"],
    queryFn: observation ? ({ signal }) => verifySession(observation.user, signal) : skipToken,
    networkMode: "always",
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  let view: View;
  if (action === "sign-out") {
    view = { state: "loading" };
  } else if (auth.state !== "user") {
    view = auth;
  } else if (session.isPending) {
    view = { state: "loading" };
  } else if (session.isSuccess) {
    view = {
      state: "authorized",
      session: session.data,
      user: auth.user,
      key: auth.key,
      signal: auth.signal,
    };
  } else if (session.error instanceof AuthAccessError) {
    view =
      session.error.status === 403
        ? { state: "denied" }
        : { state: "signed-out", message: "Your session expired. Sign in again." };
  } else {
    view = { state: "error", message: "Could not verify your session. Please retry." };
  }

  async function handleSignIn() {
    setAction("sign-in");
    try {
      await signInWithGoogle();
    } catch {
      setAuth({
        state: "signed-out",
        message: "Sign-in was cancelled or could not be completed. Please try again.",
      });
    } finally {
      setAction(null);
    }
  }

  async function handleSignOut() {
    setAction("sign-out");
    clearPreviousSession();
    try {
      await signOutOfGoogle();
      setAuth({ state: "signed-out" });
    } catch {
      setAuth({ state: "error", message: "Could not sign out. Please retry." });
    } finally {
      clearPreviousSession();
      setAction(null);
    }
  }

  return { view, busy: action !== null, handleSignIn, handleSignOut };
}
