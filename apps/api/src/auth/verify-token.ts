import { createRemoteJWKSet, jwtVerify } from "jose";
import type { JWTVerifyGetKey } from "jose";

const firebaseKeys = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  ),
);

export async function verifyFirebaseToken(
  token: string,
  projectId: string,
  keys: JWTVerifyGetKey = firebaseKeys,
) {
  const { payload } = await jwtVerify(token, keys, {
    audience: projectId,
    issuer: `https://securetoken.google.com/${projectId}`,
    algorithms: ["RS256"],
  });
  const now = Math.floor(Date.now() / 1000);
  if (
    !payload.sub ||
    payload.sub.length > 128 ||
    typeof payload.exp !== "number" ||
    typeof payload.iat !== "number" ||
    payload.iat > now ||
    typeof payload.auth_time !== "number" ||
    !Number.isSafeInteger(payload.auth_time) ||
    payload.auth_time < 0 ||
    payload.auth_time > now
  ) {
    throw new Error("Invalid Firebase token claims");
  }
  return { ...payload, sub: payload.sub, auth_time: payload.auth_time };
}
