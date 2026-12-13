import { QueryClient } from "@tanstack/react-query";

/** Create one cache per SPA instance or isolated test. */
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { staleTime: 60_000 } },
  });
}
