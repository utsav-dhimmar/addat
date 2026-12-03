import type { AuthSession } from "@repo/schemas/auth-session";

export type OwnerConfig = { projectId: string; allowedUid: string };
export type TokenVerifier = (
  token: string,
  projectId: string,
) => Promise<{ sub?: string; email?: unknown }>;

type OwnerAuthorization =
  | { kind: "authorized"; user: AuthSession }
  | { kind: "unauthorized" }
  | { kind: "forbidden" };

export async function authorizeOwner(
  token: string,
  { projectId, allowedUid }: OwnerConfig,
  verify: TokenVerifier,
): Promise<OwnerAuthorization> {
  let claims: Awaited<ReturnType<TokenVerifier>>;
  try {
    claims = await verify(token, projectId);
  } catch {
    return { kind: "unauthorized" };
  }
  if (claims.sub !== allowedUid) return { kind: "forbidden" };
  return {
    kind: "authorized",
    user: {
      uid: claims.sub,
      ...(typeof claims.email === "string" ? { email: claims.email } : {}),
    },
  };
}
