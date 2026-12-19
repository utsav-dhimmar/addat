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
import { requireOwner } from "../auth/require-owner";
import { connectFirestore } from "../firestore";
import { plannerRepository, PlannerError } from "./planner-repository";

const meta = { tags: ["Planner"], security: [{ firebaseBearer: [] }] };
const content = <T extends z.ZodType>(schema: T) => ({ "application/json": { schema } });
const body = <T extends z.ZodType>(schema: T) => ({ required: true, content: content(schema) });
const error = (description: string) => ({ description, content: content(errorResponseSchema) });
const errors = {
  400: error("Invalid planner input"),
  401: error("Unauthorized"),
  403: error("Forbidden"),
  404: error("Missing record"),
  409: error("Stale revision or incompatible state"),
  503: error("Planner unavailable"),
};
const saved = { description: "Saved revision", content: content(resultSchema) };
const update = { 200: saved, ...errors };
const taskParams = z.object({ taskId: taskIdSchema });
const templateParams = z.object({ templateId: uuidSchema });
const read = createRoute({
  ...meta,
  method: "get",
  operationId: "getPlannerWeek",
  path: "/planner/week",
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
  request: { params: templateParams, body: body(createTemplateSchema) },
  responses: { 201: saved, ...errors },
});
const schedule = createRoute({
  ...meta,
  method: "patch",
  operationId: "editWeekdayTemplate",
  path: "/planner/templates/{templateId}",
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
    requireOwner(verify),
    async (c, next) => {
      c.set("habitCalendar", ownerCalendar(c.env.OWNER_TIME_ZONE));
      await next();
    },
  );
  app.onError((e, c) => {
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
