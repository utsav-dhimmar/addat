import { validate } from "@scalar/openapi-parser";
import { describe, expect, it } from "vitest";
import { z } from "@hono/zod-openapi";
import { parse } from "yaml";
import app from "../src/index";

const enabled = { APP_ENV: "development", API_DOCS_ENABLED: "true" };

function jsonResponse(schema: object) {
  return expect.objectContaining({ content: { "application/json": { schema } } });
}

/** A generated `tagIds` array: catalog UUIDs, at most five and distinct. */
const selection = expect.objectContaining({
  type: "array",
  maxItems: 5,
  uniqueItems: true,
  items: expect.objectContaining({ type: "string", format: "uuid" }),
});

const errorRef = { $ref: "#/components/schemas/ErrorResponse" };

/** Reads one named component schema out of a parsed OpenAPI document. */
function component(document: unknown, name: string) {
  const { components } = z
    .object({ components: z.object({ schemas: z.record(z.string(), z.unknown()) }) })
    .parse(document);
  return components.schemas[name];
}

/** The `required` lists of every branch of a generated union, in order. */
function requiredOf(schema: unknown) {
  return z
    .array(
      z.object({ required: z.array(z.string()), properties: z.record(z.string(), z.unknown()) }),
    )
    .parse(z.object({ oneOf: z.array(z.unknown()) }).parse(schema).oneOf);
}

/** Every property name of a generated object schema, including the branches of a union. */
function propertiesOf(schema: unknown): string[] {
  const object = z
    .object({
      properties: z.record(z.string(), z.unknown()).optional(),
      oneOf: z.array(z.unknown()).optional(),
    })
    .parse(schema);
  return [
    ...Object.keys(object.properties ?? {}),
    ...(object.oneOf ?? []).flatMap((branch) => propertiesOf(branch)),
  ];
}

/** One operation of a generated document, with its description, request body and responses left unparsed. */
function operation(document: unknown, path: string, method: string) {
  const { paths } = z
    .object({ paths: z.record(z.string(), z.record(z.string(), z.unknown())) })
    .parse(document);
  return z
    .object({
      description: z.string().optional(),
      requestBody: z.unknown().optional(),
      responses: z.record(z.string(), z.unknown()),
    })
    .parse(paths[path]?.[method]);
}

/** The JSON schema carried by a request body or response, if it has one. */
function jsonSchema(node: unknown) {
  const media = z
    .object({
      content: z.object({ "application/json": z.object({ schema: z.unknown() }).optional() }),
    })
    .safeParse(node);
  return media.success ? media.data.content["application/json"]?.schema : undefined;
}

/** `required` and `properties` of a generated object schema. */
const objectSchema = z.object({
  required: z.array(z.string()),
  properties: z.record(z.string(), z.unknown()),
});

describe("API documentation", () => {
  it("renders Scalar with the same-origin OpenAPI URL", async () => {
    const response = await app.request("/docs", {}, enabled);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(response.headers.get("Strict-Transport-Security")).toBe(
      "max-age=31536000; includeSubDomains",
    );
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("Content-Security-Policy")).toBe("frame-ancestors 'none'");
    const html = await response.text();
    expect(html).toContain("Scalar.createApiReference");
    expect(html).toContain('"/openapi.yaml"');
    const scalarScripts = [
      ...html.matchAll(/<script\b[^>]*\bsrc="([^"]*@scalar\/api-reference[^"]*)"/g),
    ];
    expect(scalarScripts.map((script) => script[1])).toEqual([
      "https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.89.0",
    ]);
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
          "/api/auth/sign-out": {
            post: expect.objectContaining({
              operationId: "signOut",
              security: [{ firebaseBearer: [] }],
              responses: {
                "204": {
                  description: "Sign-out recorded",
                  headers: { "Cache-Control": { schema: { type: "string", enum: ["no-store"] } } },
                },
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
              description: expect.stringContaining("tagIds"),
              responses: expect.objectContaining({
                "200": jsonResponse({ $ref: "#/components/schemas/HabitList" }),
                "503": jsonResponse(errorSchema),
              }),
            }),
            post: expect.objectContaining({
              operationId: "createHabit",
              security: [{ firebaseBearer: [] }],
              description: expect.stringContaining("Omit tagIds"),
              requestBody: expect.objectContaining({
                required: true,
                content: {
                  "application/json": { schema: { $ref: "#/components/schemas/CreateHabit" } },
                },
              }),
              responses: expect.objectContaining({
                "201": jsonResponse({ $ref: "#/components/schemas/HabitSummary" }),
                "400": jsonResponse(errorSchema),
                "401": jsonResponse(errorSchema),
                "403": jsonResponse(errorSchema),
                "503": jsonResponse(errorSchema),
              }),
            }),
          },
          "/api/habits/{habitId}": {
            patch: expect.objectContaining({
              operationId: "changeHabit",
              security: [{ firebaseBearer: [] }],
              description: expect.stringContaining("setTags"),
              requestBody: expect.objectContaining({
                required: true,
                content: {
                  "application/json": { schema: { $ref: "#/components/schemas/ChangeHabit" } },
                },
              }),
              responses: expect.objectContaining({
                "200": jsonResponse({ $ref: "#/components/schemas/HabitSummary" }),
                "400": jsonResponse(errorSchema),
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
    expect(operation(document, "/api/auth/sign-out", "post").requestBody).toBeUndefined();
  }, 15000);

  it("describes the assignment fields and errors of every operation that takes tags", async () => {
    const response = await app.request("/openapi.yaml", {}, enabled);
    const document: unknown = parse(await response.text());

    // Habits: optional tags at creation for both types, resolved tags and a tag revision on summaries.
    expect(document).toMatchObject({
      paths: {
        "/api/habits/{habitId}": {
          patch: {
            responses: expect.objectContaining({
              409: jsonResponse(errorRef),
            }),
          },
        },
      },
    });
    for (const name of ["CreateHabit", "ChangeHabit", "HabitSummary"]) {
      const branches = requiredOf(component(document, name));
      expect(branches.length, name).toBeGreaterThan(1);
      for (const branch of branches) {
        if (name !== "ChangeHabit" || branch.required.includes("tagIds"))
          expect(branch.properties.tagIds, name).toEqual(selection);
      }
    }
    // Creation leaves the set optional; a replacement and every summary require it.
    for (const branch of requiredOf(component(document, "CreateHabit")))
      expect(branch.required).not.toContain("tagIds");
    expect(requiredOf(component(document, "ChangeHabit")).map((branch) => branch.required)).toEqual(
      [["action", "target"], ["action"], ["action", "tagIds", "tagRevision"]],
    );
    for (const branch of requiredOf(component(document, "HabitSummary"))) {
      expect(branch.required).toEqual(expect.arrayContaining(["tagIds", "tagRevision"]));
      expect(branch.properties.tagRevision).toEqual(
        expect.objectContaining({ type: "integer", minimum: 0 }),
      );
    }
    // Entry contracts carry no assignment fields.
    for (const name of ["SaveHabitEntry", "SavedHabitEntry", "HabitHistory"]) {
      const properties = propertiesOf(component(document, name));
      expect(
        properties.some((key) => /tag/i.test(key)),
        name,
      ).toBe(false);
    }
    // The error envelope can name the field at fault, which is how an unavailable tag is told apart.
    expect(component(document, "ErrorResponse")).toEqual({
      type: "object",
      properties: {
        error: expect.objectContaining({ type: "string" }),
        field: expect.objectContaining({ type: "string" }),
      },
      required: ["error"],
    });
  });

  it("describes the assignment fields of every planner operation", async () => {
    const response = await app.request("/openapi.yaml", {}, enabled);
    const document: unknown = parse(await response.text());
    const template = "/api/planner/templates/{templateId}";
    const occurrence = template + "/occurrences/{date}";
    const request = (path: string, method: string) =>
      jsonSchema(operation(document, path, method).requestBody);

    // Creating a template and saving a task take an optional selection.
    for (const [path, method] of [
      ["/api/planner/tasks/{taskId}", "put"],
      [template, "put"],
    ] as const) {
      const body = objectSchema.parse(request(path, method));
      expect(body.properties.tagIds, path).toEqual(selection);
      expect(body.required, path).not.toContain("tagIds");
      expect(operation(document, path, method).description).toContain("tagIds");
    }

    // Template changes and single-date edits name their action in the body. A date
    // quotes both revisions, and resetting takes no selection.
    const changes = requiredOf(request(template, "patch"));
    expect(changes.map((branch) => branch.required)).toEqual([
      ["revision", "date", "action", "title"],
      ["revision", "date", "action"],
      ["revision", "date", "action", "tagIds"],
    ]);
    const edits = requiredOf(request(occurrence, "put"));
    expect(edits.map((branch) => branch.required)).toEqual([
      ["revision", "templateRevision", "action", "title"],
      ["revision", "templateRevision", "action", "done"],
      ["revision", "templateRevision", "action", "skipped"],
      ["revision", "templateRevision", "action", "tagIds"],
      ["revision", "templateRevision", "action"],
    ]);
    expect(edits.at(-1)?.properties.tagIds).toBeUndefined();
    for (const branches of [changes, edits])
      expect(
        branches.find((branch) => branch.required.includes("tagIds"))?.properties.tagIds,
      ).toEqual(selection);
    for (const [path, method, word] of [
      [template, "patch", "setTags"],
      [occurrence, "put", "resetTags"],
    ] as const)
      expect(operation(document, path, method).description).toContain(word);

    // A week resolves the tags and the override indicator on every row, and the dated
    // tag changes on every schedule. Nothing storage-only is part of the contract.
    const week = z
      .object({
        properties: z.object({
          tasks: z.object({ items: objectSchema }),
          templates: z.object({
            items: z.object({
              ...objectSchema.shape,
              additionalProperties: z.unknown().optional(),
            }),
          }),
        }),
      })
      .parse(jsonSchema(operation(document, "/api/planner/week", "get").responses["200"]));
    const task = week.properties.tasks.items;
    expect(task.required).toEqual(expect.arrayContaining(["tagIds", "tagOverride"]));
    expect(task.properties.tagIds).toEqual(selection);
    expect(task.properties.tagOverride).toEqual(expect.objectContaining({ type: "boolean" }));
    const schedule = week.properties.templates.items;
    expect(schedule.required).toContain("tags");
    expect(schedule.additionalProperties).toBe(false);
    expect(schedule.properties).not.toHaveProperty("detached");
    expect(schedule.properties.tags).toEqual(
      expect.objectContaining({
        type: "array",
        items: expect.objectContaining({
          properties: expect.objectContaining({ date: expect.any(Object), tagIds: selection }),
        }),
      }),
    );

    // A milestone save takes an optional selection, and every listed milestone names its tags.
    const milestone = "/api/planner/milestones/{milestoneId}";
    const body = objectSchema.parse(request(milestone, "put"));
    expect(body.properties.tagIds).toEqual(selection);
    expect(body.required).not.toContain("tagIds");
    expect(operation(document, milestone, "put").description).toContain("tagIds");
    const listed = z
      .object({ properties: z.object({ milestones: z.object({ items: objectSchema }) }) })
      .parse(jsonSchema(operation(document, "/api/planner/milestones", "get").responses["200"]));
    expect(listed.properties.milestones.items.required).toContain("tagIds");
    expect(listed.properties.milestones.items.properties.tagIds).toEqual(selection);
  });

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
