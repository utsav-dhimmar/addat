import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import type { Context } from "hono";
import { ownerCalendar } from "@repo/domain/habit-tracking";
import { errorResponseSchema } from "@repo/schemas/error-response";
import {
  createTemplateSchema,
  dateSchema,
  deleteQuerySchema,
  editTextSchema,
  mondaySchema,
  occurrenceEditSchema,
  planSchema,
  resultSchema,
  saveTaskSchema,
  scheduleEditSchema,
  taskIdSchema,
  uuidSchema,
} from "@repo/schemas/planner";
import type { PlannerWrite } from "@repo/schemas/planner";
import type { WorkerEnv } from "../worker-env";
import type { TokenVerifier } from "../auth/owner-service";
import type { ReadSignOutAt } from "../auth/owner-session-store";
import { requireOwner } from "../auth/require-owner";
import { connectFirestore } from "../firestore";
import { plannerRepository, PlannerError } from "./planner-repository";
import { TagAssignmentError, tagAssignmentResponse } from "../tags/tag-lookup";
import { milestoneRepository } from "./milestone-repository";
import {
  milestoneQuerySchema,
  milestoneParamsSchema,
  milestoneYearSchema,
  milestoneResultSchema,
  saveMilestoneSchema,
  removeMilestoneSchema,
} from "@repo/schemas/milestone";

const meta = { tags: ["Planner"], security: [{ firebaseBearer: [] }] };
const content = <T extends z.ZodType>(schema: T) => ({ "application/json": { schema } });
const body = <T extends z.ZodType>(schema: T) => ({ required: true, content: content(schema) });
const error = (description: string) => ({ description, content: content(errorResponseSchema) });
const errors = {
  400: error("Invalid planner input, or a tag that is not in your catalog"),
  401: error("Unauthorized"),
  403: error("Forbidden"),
  404: error("Missing record"),
  409: error("Stale revision or incompatible state"),
  503: error("Planner unavailable"),
};
const saved = { description: "Saved revision", content: content(resultSchema) };
const update = { 200: saved, ...errors };
const milestonePath = "/planner/milestones/{milestoneId}";
const milestoneSaved = { description: "Saved revision", content: content(milestoneResultSchema) };
const milestones = createRoute({
  ...meta,
  method: "get",
  operationId: "getMilestones",
  path: "/planner/milestones",
  description:
    "List milestones for a calendar year (0100–9999). Defaults to the current owner year. Each milestone carries its current tagIds.",
  request: { query: milestoneQuerySchema },
  responses: {
    200: { description: "One calendar year", content: content(milestoneYearSchema) },
    400: errors[400],
    401: errors[401],
    403: errors[403],
    503: errors[503],
  },
});
const saveMilestone = createRoute({
  ...meta,
  method: "put",
  operationId: "saveMilestone",
  path: milestonePath,
  description:
    "Use revision zero to create or the saved revision to replace. A target date must be in the selected year. Moving preserves title, notes, completion and tags, and a move that also changes any of them is rejected. Omit tagIds to keep the saved selection; an array replaces it and an empty array clears it.",
  request: { params: milestoneParamsSchema, body: body(saveMilestoneSchema) },
  responses: { 200: milestoneSaved, 201: milestoneSaved, ...errors },
});
const removeMilestone = createRoute({
  ...meta,
  method: "delete",
  operationId: "deleteMilestone",
  path: milestonePath,
  request: { params: milestoneParamsSchema, query: removeMilestoneSchema },
  responses: { 204: { description: "Deleted" }, ...errors },
});
const taskParams = z.object({ taskId: taskIdSchema });
const templateParams = z.object({ templateId: uuidSchema });
const read = createRoute({
  ...meta,
  method: "get",
  operationId: "getPlannerWeek",
  path: "/planner/week",
  description:
    "One resolved week. Every task row carries its effective tagIds and tagOverride, which is true when the selection is set for that date only. Templates list their dated title and tag changes.",
  request: { query: z.strictObject({ date: dateSchema.optional() }) },
  responses: { 200: { description: "Resolved week", content: content(planSchema) }, ...errors },
});
const text = createRoute({
  ...meta,
  method: "patch",
  operationId: "editWeek",
  path: "/planner/weeks/{monday}",
  request: { params: z.object({ monday: mondaySchema }), body: body(editTextSchema) },
  responses: update,
});
const task = createRoute({
  ...meta,
  method: "put",
  operationId: "savePlannerTask",
  path: "/planner/tasks/{taskId}",
  description:
    "Create or replace a dated one-off task. Omit tagIds to keep the saved selection; an array replaces it and an empty array clears it.",
  request: { params: taskParams, body: body(saveTaskSchema) },
  responses: { ...update, 201: saved },
});
const remove = createRoute({
  ...meta,
  method: "delete",
  operationId: "deletePlannerTask",
  path: "/planner/tasks/{taskId}",
  request: { params: taskParams, query: deleteQuerySchema },
  responses: { 204: { description: "Deleted" }, ...errors },
});
const create = createRoute({
  ...meta,
  method: "put",
  operationId: "createWeekdayTemplate",
  path: "/planner/templates/{templateId}",
  description:
    "Start a template on a matching date today or later. Omit tagIds to start untagged; a selection applies from the first date until a later tag change.",
  request: { params: templateParams, body: body(createTemplateSchema) },
  responses: { 201: saved, ...errors },
});
const schedule = createRoute({
  ...meta,
  method: "patch",
  operationId: "editWeekdayTemplate",
  path: "/planner/templates/{templateId}",
  description:
    "Rename, setTags or stop from a matching date covered today or later. A change applies until the next change of its kind, so a rename leaves the tags alone and setTags leaves the titles alone. setTags replaces the whole set from that date; an empty array clears it.",
  request: { params: templateParams, body: body(scheduleEditSchema) },
  responses: update,
});
const occurrence = createRoute({
  ...meta,
  method: "put",
  operationId: "editOccurrence",
  path: "/planner/templates/{templateId}/occurrences/{date}",
  request: {
    params: templateParams.extend({ date: dateSchema }),
    body: body(occurrenceEditSchema),
  },
  description:
    "Rename once, complete, reopen, skip, restore, setTags or resetTags for one covered date. setTags and resetTags need an open, unskipped date and check both revisions. setTags replaces the tags of that date only, even with an empty array; resetTags returns the date to the template tags. Completing keeps the tags in effect until the date is reopened.",
  responses: update,
});

const messages = {
  400: "Invalid planner input",
  404: "Record no longer available",
  409: "The plan has changed. Review the latest version.",
  503: "Planner unavailable",
};

/** Verify access before validation and open owner storage only after calendar checks. */
export function createPlannerRoutes(
  verify?: TokenVerifier,
  connect = connectFirestore,
  now = () => new Date(),
  readSignOutAt?: ReadSignOutAt,
) {
  const app = new OpenAPIHono<WorkerEnv>({
    defaultHook: (r, c) => {
      if (!r.success) return c.json({ error: messages[400] }, 400);
    },
  });
  app.use(
    "/planner/*",
    async (c, next) => {
      c.header("Cache-Control", "no-store");
      await next();
    },
    requireOwner(verify, readSignOutAt),
    async (c, next) => {
      c.set("habitCalendar", ownerCalendar(c.env.OWNER_TIME_ZONE));
      await next();
    },
  );
  app.onError((e, c) => {
    if (e instanceof TagAssignmentError) return c.json(tagAssignmentResponse, 400);
    const status =
      e instanceof PlannerError
        ? e.status
        : e instanceof HTTPException && e.status === 400
          ? 400
          : 503;
    return c.json({ error: messages[status] }, status);
  });
  const repo = async (c: Context<WorkerEnv>) =>
    plannerRepository(await connect(c.env), c.get("authUser").uid);
  const yearly = async (c: Context<WorkerEnv>) =>
    milestoneRepository(await connect(c.env), c.get("authUser").uid);
  app.openapi(milestones, async (c) => {
    const calendar = c.get("habitCalendar");
    const today = calendar.date(now());
    const year = c.req.valid("query").year ?? today.slice(0, 4);
    return c.json(await (await yearly(c)).read(year, today, calendar.timeZone), 200);
  });
  app.openapi(saveMilestone, async (c) => {
    const value = c.req.valid("json");
    const result = await (await yearly(c)).write(c.req.valid("param").milestoneId, value);
    return value.revision === 0 ? c.json(result, 201) : c.json(result, 200);
  });
  app.openapi(removeMilestone, async (c) => {
    await (
      await yearly(c)
    ).write(c.req.valid("param").milestoneId, {
      deleted: true,
      revision: Number(c.req.valid("query").revision),
    });
    return c.body(null, 204);
  });
  const write = async (c: Context<WorkerEnv>, w: PlannerWrite) =>
    (await repo(c)).write(w, () => c.get("habitCalendar").date(now()));
  app.openapi(read, async (c) => {
    const cal = c.get("habitCalendar"),
      today = cal.date(now());
    return c.json(
      await (await repo(c)).read(c.req.valid("query").date ?? today, today, cal.timeZone),
      200,
    );
  });
  app.openapi(text, async (c) =>
    c.json(
      await write(c, { kind: "text", id: c.req.valid("param").monday, value: c.req.valid("json") }),
      200,
    ),
  );
  app.openapi(task, async (c) => {
    const value = c.req.valid("json");
    const result = await write(c, { kind: "task", id: c.req.valid("param").taskId, value });
    return value.revision === 0 ? c.json(result, 201) : c.json(result, 200);
  });
  app.openapi(remove, async (c) => {
    await write(c, {
      kind: "delete",
      id: c.req.valid("param").taskId,
      value: c.req.valid("query"),
    });
    return c.body(null, 204);
  });
  app.openapi(create, async (c) =>
    c.json(
      await write(c, {
        kind: "create",
        id: c.req.valid("param").templateId,
        value: c.req.valid("json"),
      }),
      201,
    ),
  );
  app.openapi(schedule, async (c) =>
    c.json(
      await write(c, {
        kind: "schedule",
        id: c.req.valid("param").templateId,
        value: c.req.valid("json"),
      }),
      200,
    ),
  );
  app.openapi(occurrence, async (c) => {
    const { templateId, date } = c.req.valid("param");
    return c.json(
      await write(c, { kind: "occurrence", id: templateId, date, value: c.req.valid("json") }),
      200,
    );
  });
  return app;
}
