import { QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "@/shared/query-client";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import type { RouterHistory } from "@tanstack/react-router";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { vi } from "vitest";
import type { Mock } from "vitest";
import { createAppRouter } from "@/router";

/** Holds asynchronous work until the test releases it. */
export function deferred<T>() {
  const completion: { resolve?: (value: T) => void } = {};
  const promise = new Promise<T>((finish) => {
    completion.resolve = finish;
  });
  if (!completion.resolve) throw new Error("Promise is not initialized");
  return { promise, resolve: completion.resolve };
}

export async function chooseOption(trigger: HTMLElement, name: string) {
  fireEvent.click(trigger);
  const option = await screen.findByRole("option", { name });
  fireEvent.pointerDown(option, { pointerType: "mouse" });
  fireEvent.click(option);
}

export async function searchOption(input: HTMLElement, name: string) {
  fireEvent.input(input, { target: { value: name }, inputType: "insertText" });
  fireEvent.click(await screen.findByRole("option", { name }));
}

export async function searchHabit(trigger: HTMLElement, name: string) {
  fireEvent.click(trigger);
  await searchOption(await screen.findByRole("combobox", { name: "Search habits" }), name);
}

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

/**
 * Installs a `fetch` stub that keeps catalog reads out of a feature's reply queue.
 * Requests to `/api/tags` go to `catalog` and everything else to `api`, so ordered
 * replies queued on `api` are consumed only by that feature's own requests. The
 * catalog answers with no tags unless a test supplies or queues its own replies.
 * Returns the catalog mock.
 */
export function stubFeatureFetch(
  api: Mock<typeof fetch>,
  catalog: Mock<typeof fetch> = vi.fn<typeof fetch>(async () => Response.json([])),
) {
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>((input, init) =>
      String(input).includes("/api/tags") ? catalog(input, init) : api(input, init),
    ),
  );
  return catalog;
}
