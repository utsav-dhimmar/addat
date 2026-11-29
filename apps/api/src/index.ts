import { Hono } from "hono";
import { healthRoutes } from "./routes/health";
import { weekInfoRoutes } from "./routes/week-info";

const app = new Hono()
  .route("/api", healthRoutes)
  .route("/api", weekInfoRoutes)
  .notFound((c) => c.json({ error: "Not found" }, 404))
  .onError((error, c) => {
    console.error("Unhandled API error:", error);
    return c.json({ error: "Internal server error" }, 500);
  });

export default app;
