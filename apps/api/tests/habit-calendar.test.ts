import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { requireHabitCalendar } from "../src/habits/require-habit-calendar";
import type { WorkerEnv } from "../src/worker-env";

describe("habit calendar binding", () => {
  it("fails closed before the storage handler for invalid or missing configuration", async () => {
    const storage = vi.fn();
    const app = new Hono<WorkerEnv>().get("/habits", requireHabitCalendar, (c) => {
      storage();
      return c.json({ timeZone: c.get("habitCalendar").timeZone });
    });
    for (const env of [{}, { OWNER_TIME_ZONE: "invalid" }, { OWNER_TIME_ZONE: "+05:30" }]) {
      expect((await app.request("/habits", {}, env)).status).toBe(503);
    }
    expect(storage).not.toHaveBeenCalled();
    const response = await app.request("/habits", {}, { OWNER_TIME_ZONE: "Asia/Kolkata" });
    expect(await response.json()).toEqual({ timeZone: "Asia/Kolkata" });
    expect(storage).toHaveBeenCalledOnce();
  });
});
