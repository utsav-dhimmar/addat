import { createPlannerRoutes } from "./planner/planner-routes";
import { OpenAPIHono } from "@hono/zod-openapi";
import { authSessionRoutes } from "./auth/session-routes";
import { weekInfoRoutes } from "./calendar/week-info-routes";
import { createDocumentationRoutes } from "./documentation/documentation-routes";
import { habitRoutes } from "./habits/habit-routes";
import { healthRoutes } from "./health/health-routes";
import { tagRoutes } from "./tags/tag-routes";
import type { WorkerEnv } from "./worker-env";

const app = new OpenAPIHono<WorkerEnv>();

app.use("*", async (c, next) => {
  await next();
  c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  c.header("X-Frame-Options", "DENY");
  c.header("Content-Security-Policy", "frame-ancestors 'none'");
});

app
  .route("/api", authSessionRoutes)
  .route("/api", healthRoutes)
  .route("/api", weekInfoRoutes)
  .route("/api", tagRoutes)
  .route("/api", habitRoutes)
  .route("/api", createPlannerRoutes())
  .notFound((c) => c.json({ error: "Not found" }, 404))
  .onError((error, c) => {
    console.error("Unhandled API error:", error);
    return c.json({ error: "Internal server error" }, 500);
  });

app.openAPIRegistry.registerComponent("securitySchemes", "firebaseBearer", {
  type: "http",
  scheme: "bearer",
  bearerFormat: "JWT",
  description: "Firebase Authentication ID token from the configured project.",
});

app.route(
  "/",
  createDocumentationRoutes(() =>
    app.getOpenAPI31Document({
      openapi: "3.1.0",
      info: {
        title: "Addat API",
        version: "0.1.0",
        description: "Health, calendar, and authentication operations for the single-user planner.",
        license: { name: "UNLICENSED" },
      },
      servers: [{ url: "/" }],
    }),
  ),
);

export default app;
