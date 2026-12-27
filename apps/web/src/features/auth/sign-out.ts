import type { AuthUser } from "@/features/auth/auth.types";
import { requestWithToken } from "@/shared/http/request";

/** Gives token acquisition and the sign-out request a shared deadline. */
export async function recordSignOut(user: AuthUser) {
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => {
      controller.abort();
      reject(new Error("Sign-out request timed out"));
    }, 5000);
  });

  try {
    await Promise.race([
      requestWithToken(user, "/api/auth/sign-out", {
        method: "POST",
        empty: true,
        signal: controller.signal,
      }),
      deadline,
    ]);
  } finally {
    clearTimeout(timeout);
  }
}
