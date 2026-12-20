import { validate } from "@scalar/openapi-parser";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import app from "../src/index";

const enabled = { APP_ENV: "development", API_DOCS_ENABLED: "true" };

function jsonResponse(schema: object) {
  return expect.objectContaining({ content: { "application/json": { schema } } });
}

describe("API documentation", () => {
  it("renders Scalar with the same-origin OpenAPI URL", async () => {
    const response = await app.request("/docs", {}, enabled);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    const html = await response.text();
    expect(html).toContain("Scalar.createApiReference");
    expect(html).toContain('"/openapi.yaml"');
  });

  it("serves the canonical API contract", async () => {
    const response = await app.request("/openapi.yaml", {}, enabled);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/yaml");
    const yaml = await response.text();
    const { valid, errors } = await validate(yaml);
    expect(valid, JSON.stringify(errors)).toBe(true);

    const errorSchema = { $ref: "#/components/schemas/ErrorResponse" };
    const planner = (params: string[], status: number) =>
      expect.objectContaining({
        security: [{ firebaseBearer: [] }],
        parameters: params.map((name) => expect.objectContaining({ name })),
        responses: expect.objectContaining({
          [status]:
            status === 204
              ? expect.objectContaining({ description: "Deleted" })
              : jsonResponse(expect.any(Object)),
          400: jsonResponse(errorSchema),
          401: jsonResponse(errorSchema),
          403: jsonResponse(errorSchema),
          ...(params.includes("year") ? {} : { 409: jsonResponse(errorSchema) }),
          503: jsonResponse(errorSchema),
        }),
      });
    const document: unknown = parse(yaml);
    expect(document).toMatchObject({
      paths: {
        "/api/planner/milestones": {
          get: {
            responses: {
              200: jsonResponse(
                expect.objectContaining({ required: ["year", "today", "timeZone", "milestones"] }),
              ),
            },
          },
        },
        "/api/planner/milestones/{milestoneId}": {
          put: {
            description: expect.stringContaining("selected year"),
            requestBody: {
              required: true,
              content: {
                "application/json": {
                  schema: {
                    required: ["year", "title", "notes", "targetDate", "done", "revision"],
                  },
                },
              },
            },
            responses: { 200: jsonResponse(expect.any(Object)), 404: jsonResponse(errorSchema) },
          },
          delete: {
            responses: { 404: jsonResponse(errorSchema) },
            parameters: expect.arrayContaining([
              expect.objectContaining({ name: "revision", in: "query", required: true }),
            ]),
          },
        },
      },
    });
    expect(document).toEqual(
      expect.objectContaining({
        openapi: "3.1.0",
        servers: [{ url: "/" }],
        paths: {
          "/api/planner/milestones": { get: planner(["year"], 200) },
          "/api/planner/milestones/{milestoneId}": {
            put: planner(["milestoneId"], 201),
            delete: planner(["milestoneId", "revision"], 204),
          },
          "/api/planner/week": { get: planner(["date"], 200) },
          "/api/planner/weeks/{monday}": { patch: planner(["monday"], 200) },
          "/api/planner/tasks/{taskId}": {
            put: planner(["taskId"], 201),
            delete: planner(["taskId", "revision", "templateRevision"], 204),
          },
          "/api/planner/templates/{templateId}": {
            put: planner(["templateId"], 201),
            patch: planner(["templateId"], 200),
          },
          "/api/planner/templates/{templateId}/occurrences/{date}": {
            put: planner(["templateId", "date"], 200),
          },
          "/api/health": {
            get: expect.objectContaining({
              operationId: "getHealth",
              security: [],
              responses: {
                "200": jsonResponse({ $ref: "#/components/schemas/HealthResponse" }),
              },
            }),
          },
          "/api/week-info": {
            get: expect.objectContaining({
              operationId: "getWeekInfo",
              security: [],
              parameters: [
                expect.objectContaining({
                  name: "date",
                  in: "query",
                  required: true,
                  schema: expect.objectContaining({ type: "string", format: "date" }),
                }),
              ],
              responses: {
                "200": jsonResponse({ $ref: "#/components/schemas/WeekInfo" }),
                "400": jsonResponse(errorSchema),
              },
            }),
          },
          "/api/auth/session": {
            get: expect.objectContaining({
              operationId: "getAuthSession",
              security: [{ firebaseBearer: [] }],
              responses: {
                "200": jsonResponse({ $ref: "#/components/schemas/AuthSession" }),
                "401": jsonResponse(errorSchema),
                "403": jsonResponse(errorSchema),
                "503": jsonResponse(errorSchema),
              },
            }),
          },
          "/api/tags": {
            get: expect.objectContaining({
              operationId: "listTags",
              security: [{ firebaseBearer: [] }],
              responses: expect.objectContaining({
                "200": jsonResponse(expect.anything()),
                "401": jsonResponse(errorSchema),
              }),
            }),
            post: expect.objectContaining({
              operationId: "createTag",
              security: [{ firebaseBearer: [] }],
              requestBody: expect.objectContaining({ required: true }),
              responses: expect.objectContaining({
                "201": jsonResponse(expect.anything()),
                "409": jsonResponse(errorSchema),
              }),
            }),
          },
          "/api/tags/{tagId}": {
            patch: expect.objectContaining({
              operationId: "updateTag",
              security: [{ firebaseBearer: [] }],
              requestBody: expect.objectContaining({
                required: true,
                content: {
                  "application/json": {
                    schema: expect.objectContaining({ minProperties: 1 }),
                  },
                },
              }),
              responses: expect.objectContaining({
                "200": jsonResponse(expect.anything()),
                "404": jsonResponse(errorSchema),
              }),
            }),
            delete: expect.objectContaining({
              operationId: "deleteTag",
              security: [{ firebaseBearer: [] }],
              responses: expect.objectContaining({ "204": { description: "Deleted tag" } }),
            }),
          },
          "/api/habits": {
            get: expect.objectContaining({
              operationId: "listHabits",
              security: [{ firebaseBearer: [] }],
              responses: expect.objectContaining({
                "200": jsonResponse({ $ref: "#/components/schemas/HabitList" }),
                "503": jsonResponse(errorSchema),
              }),
            }),
            post: expect.objectContaining({
              operationId: "createHabit",
              security: [{ firebaseBearer: [] }],
              requestBody: expect.objectContaining({ required: true }),
              responses: expect.objectContaining({
                "201": jsonResponse({ $ref: "#/components/schemas/HabitSummary" }),
                "400": jsonResponse(errorSchema),
              }),
            }),
          },
          "/api/habits/{habitId}": {
            patch: expect.objectContaining({
              operationId: "changeHabit",
              security: [{ firebaseBearer: [] }],
              requestBody: expect.objectContaining({
                required: true,
                content: {
                  "application/json": { schema: { $ref: "#/components/schemas/ChangeHabit" } },
                },
              }),
              responses: expect.objectContaining({
                "200": jsonResponse({ $ref: "#/components/schemas/HabitSummary" }),
                "409": jsonResponse(errorSchema),
              }),
            }),
          },
          "/api/habits/{habitId}/entries": {
            get: expect.objectContaining({
              operationId: "listHabitEntries",
              security: [{ firebaseBearer: [] }],
              parameters: expect.arrayContaining([
                expect.objectContaining({
                  name: "from",
                  in: "query",
                  required: true,
                  schema: { type: "string", format: "date" },
                }),
                expect.objectContaining({
                  name: "to",
                  in: "query",
                  required: true,
                  schema: { type: "string", format: "date" },
                }),
              ]),
              responses: expect.objectContaining({
                "200": jsonResponse({ $ref: "#/components/schemas/HabitHistory" }),
                "400": jsonResponse(errorSchema),
              }),
            }),
          },
          "/api/habits/{habitId}/entries/{date}": {
            put: expect.objectContaining({
              operationId: "saveHabitEntry",
              security: [{ firebaseBearer: [] }],
              parameters: expect.arrayContaining([
                expect.objectContaining({ name: "date", in: "path", required: true }),
              ]),
              requestBody: expect.objectContaining({ required: true }),
              responses: expect.objectContaining({
                "200": jsonResponse({ $ref: "#/components/schemas/SavedHabitEntry" }),
                "404": jsonResponse(errorSchema),
              }),
            }),
            delete: expect.objectContaining({
              operationId: "clearHabitEntry",
              security: [{ firebaseBearer: [] }],
              parameters: expect.arrayContaining([
                expect.objectContaining({
                  name: "date",
                  in: "path",
                  required: true,
                  schema: { type: "string", format: "date" },
                }),
              ]),
              responses: expect.objectContaining({
                "204": { description: "Entry cleared" },
                "400": jsonResponse(errorSchema),
              }),
            }),
          },
        },
        components: expect.objectContaining({
          securitySchemes: {
            firebaseBearer: expect.objectContaining({
              type: "http",
              scheme: "bearer",
              bearerFormat: "JWT",
            }),
          },
        }),
      }),
    );
  }, 15000);

  it.each([
    {},
    { API_DOCS_ENABLED: "true" },
    { APP_ENV: "development" },
    { APP_ENV: "development", API_DOCS_ENABLED: "false" },
    { APP_ENV: "development", API_DOCS_ENABLED: "yes" },
    { APP_ENV: "prodution", API_DOCS_ENABLED: "true" },
    { APP_ENV: "production", API_DOCS_ENABLED: "true" },
  ])("returns 404 for both routes with bindings %j", async (bindings) => {
    for (const path of ["/docs", "/openapi.yaml"]) {
      const response = await app.request(path, {}, bindings);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: "Not found" });
    }
  });
});
