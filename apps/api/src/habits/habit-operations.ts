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
    // Entry operations take no tags, so their validation error names only input and dates.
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
  409: {
    description: "Habit is archived, or the tag revision is older than the saved one",
    content: { "application/json": { schema: errorResponseSchema } },
  },
  503: {
    description: "Habit service unavailable",
    content: { "application/json": { schema: errorResponseSchema } },
  },
};

/** The 400 of an operation that can assign tags. Its body names the `tagIds` field when a tag is unavailable. */
const assignmentError = {
  description:
    "Invalid input, or a selected tag that is not in the owner's catalog (the body then names tagIds)",
  content: { "application/json": { schema: errorResponseSchema } },
};

const ownerErrors = { 401: errors[401], 403: errors[403], 503: errors[503] };
const entryErrors = { ...ownerErrors, 400: errors[400], 404: errors[404] };

export const listHabitsOperation = createRoute({
  method: "get",
  path: "/habits",
  operationId: "listHabits",
  tags,
  security,
  description:
    "Lists every habit, archived ones included, with today's recorded entries. tagIds holds only tags still in the catalog.",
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
  description:
    "Creates a habit tracked from the owner's current date. Omit tagIds to create it untagged.",
  request: {
    body: { required: true, content: { "application/json": { schema: createHabitSchema } } },
  },
  responses: {
    201: {
      description: "Created habit",
      content: { "application/json": { schema: habitSummarySchema } },
    },
    400: assignmentError,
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
  description:
    "Applies one change. setTags replaces the whole tag set and takes the tagRevision last read for the habit; setTarget and archive keep the assignment.",
  request: {
    params: habitParamsSchema,
    body: { required: true, content: { "application/json": { schema: changeHabitSchema } } },
  },
  responses: {
    200: {
      description: "Updated habit summary",
      content: { "application/json": { schema: habitSummarySchema } },
    },
    ...entryErrors,
    400: assignmentError,
    409: errors[409],
  },
});
