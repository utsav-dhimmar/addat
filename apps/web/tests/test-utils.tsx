import { QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "@/shared/query-client";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import type { RouterHistory } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { createAppRouter } from "@/router";

/** A deterministic client: no retries or focus refetches during a test. */
export function testQueryClient() {
  const client = createQueryClient();
  client.setDefaultOptions({
    queries: { ...client.getDefaultOptions().queries, retry: false, refetchOnWindowFocus: false },
  });
  return client;
}

/** Renders an element beneath one QueryClient. */
export function renderWithQuery(element: ReactElement, client = testQueryClient()) {
  return render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
}

/** Creates the real app router with memory history at a path. */
export function createTestRouter(path: string, history?: RouterHistory) {
  return createAppRouter(history ?? createMemoryHistory({ initialEntries: [path] }));
}

/** Renders the SPA at a path and returns its client for cache assertions. */
export function renderAt(path: string) {
  const client = testQueryClient();
  const rendered = renderWithQuery(<RouterProvider router={createTestRouter(path)} />, client);
  return { client, ...rendered };
}
