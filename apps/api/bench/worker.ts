import { AsyncLocalStorage } from "node:async_hooks";
import app from "../src/index";
import type { WorkerEnv } from "../src/worker-env";

type Upstream = "oauth" | "firestore" | "jwks";
type Span = { kind: Upstream; start: number; end: number };
const timings = new AsyncLocalStorage<Span[]>();
const upstreamFetch = globalThis.fetch.bind(globalThis);
const hosts = new Map<string, Upstream>([
  ["oauth2.googleapis.com", "oauth"],
  ["firestore.googleapis.com", "firestore"],
  ["www.googleapis.com", "jwks"],
]);

globalThis.fetch = async (input, init) => {
  const spans = timings.getStore();
  if (!spans) return upstreamFetch(input, init);
  const host = new URL(input instanceof Request ? input.url : input).hostname;
  const kind = hosts.get(host);
  if (!kind) return upstreamFetch(input, init);
  const start = performance.now();
  try {
    return await upstreamFetch(input, init);
  } finally {
    spans.push({ kind, start, end: performance.now() });
  }
};

export default {
  async fetch(
    request: Request,
    env: WorkerEnv["Bindings"] & { LATENCY_BENCHMARK_KEY?: string },
    context: ExecutionContext,
  ) {
    if (
      !env.LATENCY_BENCHMARK_KEY ||
      request.headers.get("X-Latency-Key") !== env.LATENCY_BENCHMARK_KEY
    ) {
      return app.fetch(request, env, context);
    }

    const start = performance.now();
    const spans: Span[] = [];
    const response = await timings.run(spans, () => app.fetch(request, env, context));
    const headers = new Headers(response.headers);
    const values = [`worker;dur=${(performance.now() - start).toFixed(1)}`];
    for (const kind of hosts.values()) {
      const calls = spans.filter((span) => span.kind === kind);
      const elapsed = calls.reduce((sum, call) => sum + call.end - call.start, 0);
      const first = calls[0];
      const window = first
        ? Math.max(...calls.map((call) => call.end)) - Math.min(...calls.map((call) => call.start))
        : 0;
      values.push(`${kind};dur=${elapsed.toFixed(1)};desc="${calls.length}"`);
      if (kind === "firestore") values.push(`firestore-window;dur=${window.toFixed(1)}`);
    }
    headers.set("Server-Timing", values.join(", "));
    headers.set("Cache-Control", "no-store");
    return new Response(response.body, { status: response.status, headers });
  },
};
