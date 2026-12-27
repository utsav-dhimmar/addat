import type { AuthSession } from "@repo/schemas/auth-session";

export type OwnerConfig = { projectId: string; allowedUid: string };
export type TokenVerifier = (
  token: string,
  projectId: string,
) => Promise<{ sub?: string; email?: unknown; auth_time: number }>;

type OwnerAuthorization =
  | { kind: "authorized"; user: AuthSession }
  | { kind: "unauthorized" }
  | { kind: "forbidden" }
  | { kind: "unavailable" };

export async function authorizeOwner(
  token: string,
  { projectId, allowedUid }: OwnerConfig,
  verify: TokenVerifier,
  readSignOutAt: (uid: string) => Promise<number | undefined>,
): Promise<OwnerAuthorization> {
  let claims: Awaited<ReturnType<TokenVerifier>>;
  try {
    claims = await verify(token, projectId);
  } catch {
    return { kind: "unauthorized" };
  }
  if (claims.sub !== allowedUid) return { kind: "forbidden" };

  let signOutAt: number | undefined;
  try {
    signOutAt = await readSignOutAt(claims.sub);
  } catch {
    return { kind: "unavailable" };
  }
  if (signOutAt !== undefined && claims.auth_time <= signOutAt) {
    return { kind: "unauthorized" };
  }

  return {
    kind: "authorized",
    user: {
      uid: claims.sub,
      ...(typeof claims.email === "string" ? { email: claims.email } : {}),
    },
  };
}
