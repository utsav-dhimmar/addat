import { vi } from "vitest";
import { observeAuth, signOutOfGoogle } from "@/features/auth/auth-client";
import { verifySession } from "@/features/auth/session-query";
import { recordSignOut } from "@/features/auth/sign-out";
import type { AuthUser } from "@/features/auth/auth.types";

/** The allowlisted identity used by protected-route tests. */
export const owner: AuthUser = { uid: "owner", getIdToken: async () => "token" };

/**
 * Installs the mocked Firebase observer and returns controls for a test file.
 * Each test file must still declare its own `vi.mock` for the auth modules.
 */
export function authObserver() {
  let listener: ((user: AuthUser | null) => void) | undefined;
  vi.mocked(observeAuth).mockImplementation((onUser) => {
    listener = onUser;
    return () => undefined;
  });
  return {
    emit(user: AuthUser | null) {
      listener?.(user);
    },
    current() {
      return listener;
    },
  };
}

/** Sets the default successful verification and sign-out responses. */
export function allowOwner() {
  vi.mocked(verifySession).mockResolvedValue({ uid: owner.uid });
  vi.mocked(recordSignOut).mockResolvedValue(undefined);
  vi.mocked(signOutOfGoogle).mockResolvedValue(undefined);
}
