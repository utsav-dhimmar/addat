import { Scalar } from "@scalar/hono-api-reference";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { stringify } from "yaml";
import type { WorkerEnv } from "../worker-env";

const requireDocsEnabled = createMiddleware<WorkerEnv>(async (c, next) => {
  const environment = c.env?.APP_ENV;
  if (
    (environment !== "development" && environment !== "staging") ||
    c.env?.API_DOCS_ENABLED !== "true"
  ) {
    return c.notFound();
  }
  await next();
});

export function createDocumentationRoutes(getDocument: () => object) {
  return new Hono<WorkerEnv>()
    .get(
      "/docs",
      requireDocsEnabled,
      Scalar({
        url: "/openapi.yaml",
        pageTitle: "Addat API Reference",
        // cdn: "https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.86.1",
        proxyUrl: "",
      }),
    )
    .get("/openapi.yaml", requireDocsEnabled, (c) => {
      return c.body(stringify(getDocument()), 200, {
        "Content-Type": "application/yaml; charset=UTF-8",
      });
    });
}
