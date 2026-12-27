import { appendFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { z } from "@hono/zod-openapi";

const [, , file] = process.argv;
if (!file)
  throw new Error(
    "Usage: wrangler tail BENCHMARK_WORKER --format json | tsx bench/invocations.ts OUTPUT",
  );
const eventSchema = z.object({
  outcome: z.enum(["ok", "exception", "exceededCpu", "canceled", "unknown"]),
  cpuTime: z.number().nonnegative().optional(),
  wallTime: z.number().nonnegative().optional(),
  event: z.object({
    request: z.object({ url: z.url(), method: z.string() }),
    response: z.object({ status: z.number() }).optional(),
  }),
});

const lines = createInterface({ input: process.stdin });
let value = "";
for await (const line of lines) {
  if (!value && !line.trimStart().startsWith("{")) continue;
  value += line + "\n";
  if (line !== "}" && !(line.startsWith("{") && line.endsWith("}"))) continue;
  const event = eventSchema.safeParse(JSON.parse(value));
  value = "";
  if (!event.success) continue;
  const { outcome, cpuTime, wallTime, event: invocation } = event.data;
  const path = new URL(invocation.request.url).pathname;
  const operation =
    path === "/api/planner/week"
      ? "week"
      : path === "/api/habits" && invocation.request.method === "GET"
        ? "habits"
        : path === "/api/planner/milestones"
          ? "year"
          : path.startsWith("/api/habits/") &&
              path.includes("/entries/") &&
              invocation.request.method === "PUT"
            ? "save"
            : undefined;
  if (operation) {
    await appendFile(
      file,
      JSON.stringify({
        operation,
        outcome,
        cpuTime,
        wallTime,
        status: invocation.response?.status,
      }) + "\n",
    );
  }
}
