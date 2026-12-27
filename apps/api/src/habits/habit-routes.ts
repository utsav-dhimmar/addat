import { OpenAPIHono } from "@hono/zod-openapi";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { TokenVerifier } from "../auth/owner-service";
import type { ReadSignOutAt } from "../auth/owner-session-store";
import { requireOwner } from "../auth/require-owner";
import { connectFirestore } from "../firestore";
import type { WorkerEnv } from "../worker-env";
import {
  changeHabitOperation,
  clearEntryOperation,
  createHabitOperation,
  historyOperation,
  listHabitsOperation,
  saveEntryOperation,
} from "./habit-operations";
import { createHabitRepository, HabitRepositoryError } from "./habit-repository";
import type { HabitRepository } from "./habit-repository.types";
import { requireHabitCalendar } from "./require-habit-calendar";
import { tagAssignmentResponse, TagAssignmentError } from "../tags/tag-lookup";

type OpenHabitRepository = (env: WorkerEnv["Bindings"], uid: string) => Promise<HabitRepository>;

const openHabitRepository: OpenHabitRepository = async (env, uid) =>
  createHabitRepository(await connectFirestore(env), uid);

export function createHabitRoutes(
  verify?: TokenVerifier,
  openRepository = openHabitRepository,
  now = () => new Date(),
  readSignOutAt?: ReadSignOutAt,
) {
  const routes = new OpenAPIHono<WorkerEnv>({
    defaultHook: (result, c) => {
      if (!result.success) return c.json({ error: "Invalid habit input" }, 400);
    },
  });

  routes.use(
    "/habits/*",
    async (c, next) => {
      c.header("Cache-Control", "no-store");
      await next();
    },
    requireOwner(verify, readSignOutAt),
    requireHabitCalendar,
  );

  routes.onError((error, c) => {
    if (error instanceof HTTPException && error.status === 400) {
      return c.json({ error: "Invalid habit input" }, 400);
    }
    // An unavailable tag is a field error, so the SPA can refresh its catalog and keep the draft.
    if (error instanceof TagAssignmentError) return c.json(tagAssignmentResponse, 400);
    if (error instanceof HabitRepositoryError) {
      switch (error.kind) {
        case "missing":
          return c.json({ error: "Habit not found" }, 404);
        case "invalidDate":
          return c.json({ error: "This date is outside the habit's tracking period" }, 400);
        case "invalidValue":
          return c.json({ error: "Value does not match the habit type" }, 400);
        case "archived":
          return c.json({ error: "This habit is archived" }, 409);
        case "staleTags":
          return c.json(
            {
              error:
                "This habit's tags were changed by another save. Review them before saving again.",
            },
            409,
          );
      }
    }
    return c.json({ error: "Habit storage unavailable" }, 503);
  });

  const open = (c: Context<WorkerEnv>) => openRepository(c.env, c.get("authUser").uid);
  const todayFor = (c: Context<WorkerEnv>) => () => c.get("habitCalendar").date(now());

  return routes
    .openapi(listHabitsOperation, async (c) => {
      const repo = await open(c);
      const today = todayFor(c)();
      const list = await repo.list(today);
      return c.json({ ...list, today, timeZone: c.get("habitCalendar").timeZone }, 200);
    })
    .openapi(createHabitOperation, async (c) => {
      const repo = await open(c);
      return c.json(await repo.create(c.req.valid("json"), todayFor(c)), 201);
    })
    .openapi(changeHabitOperation, async (c) => {
      const repo = await open(c);
      const { habitId } = c.req.valid("param");
      return c.json(await repo.change(habitId, c.req.valid("json"), todayFor(c)), 200);
    })
    .openapi(saveEntryOperation, async (c) => {
      const { habitId, date } = c.req.valid("param");
      const today = todayFor(c);
      if (date > today()) throw new HabitRepositoryError("invalidDate");
      const repo = await open(c);
      return c.json(await repo.save(habitId, date, c.req.valid("json"), today), 200);
    })
    .openapi(historyOperation, async (c) => {
      const { habitId } = c.req.valid("param");
      const repo = await open(c);
      return c.json({ entries: await repo.history(habitId, c.req.valid("query")) }, 200);
    })
    .openapi(clearEntryOperation, async (c) => {
      const { habitId, date } = c.req.valid("param");
      const today = todayFor(c);
      if (date > today()) throw new HabitRepositoryError("invalidDate");
      const repo = await open(c);
      await repo.clear(habitId, date, today);
      return c.body(null, 204);
    });
}

export const habitRoutes = createHabitRoutes();
