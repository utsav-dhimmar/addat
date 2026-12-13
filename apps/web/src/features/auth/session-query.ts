import { authSessionSchema } from "@repo/schemas/auth-session";
import type { AuthSession } from "@repo/schemas/auth-session";
import { queryOptions, skipToken } from "@tanstack/react-query";
import { requestWithToken } from "@/shared/http/request";
import { RequestAccessError } from "@/shared/http/request.types";
import type { AuthObservation, AuthUser } from "@/features/auth/auth.types";

/** 401 or 403 while verifying the current Firebase identity. */
export class AuthAccessError extends Error {
  constructor(readonly status: 401 | 403) {
    super("Access denied");
  }
}

/** Verifies a Firebase identity through the shared transport. */
export async function verifySession(user: AuthUser, signal?: AbortSignal): Promise<AuthSession> {
  try {
    return await requestWithToken(user, "/api/auth/session", {
      ...(signal ? { signal } : {}),
      parse: (body) => authSessionSchema.parse(body),
    });
  } catch (error) {
    if (error instanceof RequestAccessError) throw new AuthAccessError(error.status);
    throw error;
  }
}

/**
 * Query options for one observation. Without one, verification stays disabled.
 * Only a current, uncancelled verification may end the observation.
 */
export function sessionQueryOptions(
  observation: AuthObservation | undefined,
  verify: typeof verifySession,
) {
  return queryOptions({
    queryKey: observation?.key ?? ["planner-session"],
    staleTime: 0,
    queryFn: observation
      ? async ({ signal }) => {
          try {
            return await verify(observation.user, signal);
          } catch (error) {
            if (error instanceof AuthAccessError && !signal.aborted)
              observation.onAccessFailure(error.status);
            throw error;
          }
        }
      : skipToken,
    networkMode: "always",
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
