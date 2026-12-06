import { createRoute } from "@hono/zod-openapi";
import { errorResponseSchema } from "@repo/schemas/error-response";
import {
  changeHabitSchema,
  createHabitSchema,
  entryParamsSchema,
  habitHistorySchema,
  habitListSchema,
  habitParamsSchema,
  habitSummarySchema,
  historyRangeSchema,
  savedHabitEntrySchema,
  saveHabitEntrySchema,
} from "@repo/schemas/habit";

const security = [{ firebaseBearer: [] }];
const tags = ["Habits"];

const errors = {
  400: {
    description: "Invalid input or ineligible date",
    content: { "application/json": { schema: errorResponseSchema } },
  },
  401: {
    description: "Unauthorized",
    content: { "application/json": { schema: errorResponseSchema } },
  },
  403: {
    description: "Forbidden",
    content: { "application/json": { schema: errorResponseSchema } },
  },
  404: {
    description: "Habit not found",
    content: { "application/json": { schema: errorResponseSchema } },
  },
  503: {
    description: "Habit service unavailable",
    content: { "application/json": { schema: errorResponseSchema } },
  },
};

const ownerErrors = { 401: errors[401], 403: errors[403], 503: errors[503] };
const entryErrors = { ...ownerErrors, 400: errors[400], 404: errors[404] };

export const listHabitsOperation = createRoute({
  method: "get",
  path: "/habits",
  operationId: "listHabits",
  tags,
  security,
  responses: {
    200: {
      description: "Habits and today's recorded entries",
      content: { "application/json": { schema: habitListSchema } },
    },
    ...ownerErrors,
  },
});

export const createHabitOperation = createRoute({
  method: "post",
  path: "/habits",
  operationId: "createHabit",
  tags,
  security,
  request: {
    body: { required: true, content: { "application/json": { schema: createHabitSchema } } },
  },
  responses: {
    201: {
      description: "Created habit",
      content: { "application/json": { schema: habitSummarySchema } },
    },
    400: errors[400],
    ...ownerErrors,
  },
});

export const saveEntryOperation = createRoute({
  method: "put",
  path: "/habits/{habitId}/entries/{date}",
  operationId: "saveHabitEntry",
  tags,
  security,
  request: {
    params: entryParamsSchema,
    body: { required: true, content: { "application/json": { schema: saveHabitEntrySchema } } },
  },
  responses: {
    200: {
      description: "Saved entry and completion result",
      content: { "application/json": { schema: savedHabitEntrySchema } },
    },
    ...entryErrors,
  },
});

export const historyOperation = createRoute({
  method: "get",
  path: "/habits/{habitId}/entries",
  operationId: "listHabitEntries",
  tags,
  security,
  request: { params: habitParamsSchema, query: historyRangeSchema },
  responses: {
    200: {
      description: "Saved entries in the inclusive date range",
      content: { "application/json": { schema: habitHistorySchema } },
    },
    ...entryErrors,
  },
});

export const clearEntryOperation = createRoute({
  method: "delete",
  path: "/habits/{habitId}/entries/{date}",
  operationId: "clearHabitEntry",
  tags,
  security,
  request: { params: entryParamsSchema },
  responses: { 204: { description: "Entry cleared" }, ...entryErrors },
});

export const changeHabitOperation = createRoute({
  method: "patch",
  path: "/habits/{habitId}",
  operationId: "changeHabit",
  tags,
  security,
  request: {
    params: habitParamsSchema,
    body: { required: true, content: { "application/json": { schema: changeHabitSchema } } },
  },
  responses: {
    200: {
      description: "Updated habit summary",
      content: { "application/json": { schema: habitSummarySchema } },
    },
    409: {
      description: "Habit is archived",
      content: { "application/json": { schema: errorResponseSchema } },
    },
    ...entryErrors,
  },
});
