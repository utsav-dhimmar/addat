import { QueryClient } from "@tanstack/react-query";

/** How long private reads stay fresh within one verified session. */
export const PRIVATE_READ_STALE_TIME = 60_000;

/** Create one cache per SPA instance or isolated test. */
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { staleTime: PRIVATE_READ_STALE_TIME } },
  });
}
