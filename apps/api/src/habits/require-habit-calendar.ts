import { ownerCalendar } from "@repo/domain/habit-tracking";
import { createMiddleware } from "hono/factory";
import type { WorkerEnv } from "../worker-env";

export const requireHabitCalendar = createMiddleware<WorkerEnv>(async (c, next) => {
  let calendar: ReturnType<typeof ownerCalendar>;
  try {
    calendar = ownerCalendar(c.env?.OWNER_TIME_ZONE);
  } catch {
    return c.json({ error: "Habit calendar unavailable" }, 503);
  }
  c.set("habitCalendar", calendar);
  await next();
});
