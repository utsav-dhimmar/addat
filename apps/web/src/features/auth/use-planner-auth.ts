import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { observeAuth, signInWithGoogle, signOutOfGoogle } from "@/features/auth/auth-client";
import type {
  AccessState,
  AuthObservation,
  AuthUser,
  SessionQueryKey,
  VerifiedSession,
} from "@/features/auth/auth.types";
import { sessionQueryOptions, verifySession } from "@/features/auth/session-query";
import { recordSignOut } from "@/features/auth/sign-out";

type AuthState =
  | Exclude<AccessState, { state: "authorized" }>
  | ({ state: "user" } & AuthObservation);

let authObservation = 0;

/** Owns one auth observation and exposes the current access view and actions. */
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
      const cache = queryClient.getMutationCache();
      for (const mutation of cache.findAll({ mutationKey: previousKey.current }))
        cache.remove(mutation);
      previousKey.current = undefined;
    }
  }, [queryClient]);

  const observe = useCallback(
    (user: AuthUser | null) => {
      clearPreviousSession();
      if (user) {
        const key: SessionQueryKey = ["planner-session", user.uid, ++authObservation];
        previousKey.current = key;
        lifetime.current = new AbortController();
        setAuth({
          state: "user",
          user,
          key,
          signal: lifetime.current.signal,
          onAccessFailure(status) {
            // A late response cannot revoke a newer observation, even for the same UID.
            if (previousKey.current !== key) return;
            clearPreviousSession();
            setAuth(
              status === 403
                ? { state: "denied" }
                : { state: "signed-out", message: "Your session expired. Sign in again." },
            );
          },
        });
      } else {
        setAuth((current) => (current.state === "signed-out" ? current : { state: "signed-out" }));
      }
    },
    [clearPreviousSession],
  );

  useEffect(() => {
    let active = true;
    const unsubscribe = observeAuth(
      (user) => {
        if (active) observe(user);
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
  }, [clearPreviousSession, observe]);

  const observation: AuthObservation | undefined =
    auth.state === "user" && action !== "sign-out" ? auth : undefined;
  const session = useQuery(sessionQueryOptions(observation, verifySession));

  let view: AccessState;
  if (action === "sign-out") {
    view = { state: "loading" };
  } else if (auth.state !== "user") {
    view = auth;
  } else if (session.isPending) {
    view = { state: "loading" };
  } else if (session.isSuccess) {
    const verified: VerifiedSession = {
      user: auth.user,
      session: session.data,
      key: auth.key,
      signal: auth.signal,
      onAccessFailure: auth.onAccessFailure,
      getIdToken: () => auth.user.getIdToken(),
    };
    view = { state: "authorized", session: verified };
  } else {
    view = { state: "error", message: "Could not verify your session. Please retry." };
  }

  async function handleSignIn() {
    setAction("sign-in");
    const before = previousKey.current;
    try {
      const user = await signInWithGoogle();
      // Firebase may not notify again when the same account reauthenticates.
      if (previousKey.current === before) observe(user);
    } catch {
      if (previousKey.current === before)
        setAuth({
          state: "signed-out",
          message: "Sign-in was cancelled or could not be completed. Please try again.",
        });
    } finally {
      setAction(null);
    }
  }

  async function handleSignOut() {
    const user = auth.state === "user" ? auth.user : undefined;
    setAction("sign-out");
    clearPreviousSession();
    try {
      const recorded = user
        ? await recordSignOut(user).then(
            () => true,
            () => false,
          )
        : true;
      if (previousKey.current) return;
      await signOutOfGoogle();
      if (!previousKey.current)
        setAuth(
          recorded
            ? { state: "signed-out" }
            : {
                state: "signed-out",
                message: "You signed out on this device. Other sessions may still be signed in.",
              },
        );
    } catch {
      if (!previousKey.current)
        setAuth({ state: "error", message: "Could not sign out. Please retry." });
    } finally {
      setAction(null);
    }
  }

  return { view, busy: action !== null, handleSignIn, handleSignOut };
}
