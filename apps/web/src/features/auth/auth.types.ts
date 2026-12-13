import type { AuthSession } from "@repo/schemas/auth-session";
import type { RequestAccess } from "@/shared/http/request.types";

/** A Firebase identity that can supply a fresh ID token. */
export interface AuthUser {
  uid: string;
  getIdToken(): Promise<string>;
}

/** Session query key: scoped to one unique observation of an identity. */
export type SessionQueryKey = readonly ["planner-session", string, number];

/** One Firebase identity notification with its verification key and lifetime. */
export interface AuthObservation {
  user: AuthUser;
  key: SessionQueryKey;
  signal: AbortSignal;
  onAccessFailure(status: 401 | 403): void;
}

/**
 * The one authorized identity shared by Planner, Habits and Tags.
 *
 * It carries the token supplier, lifetime and cache prefix of a single
 * observation so a request, a query key and a cleanup all refer to the same
 * session. Features never derive their own session type from a hook return.
 */
export interface VerifiedSession extends RequestAccess {
  readonly user: AuthUser;
  readonly session: AuthSession;
  readonly key: SessionQueryKey;
}

/** Access states shown by the protected layout and its recovery views. */
export type AccessState =
  | { state: "loading" }
  | { state: "signed-out"; message?: string }
  | { state: "denied" }
  | { state: "error"; message: string }
  | { state: "authorized"; session: VerifiedSession };
