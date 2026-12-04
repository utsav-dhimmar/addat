import { createRoute, z } from "@hono/zod-openapi";
import { errorResponseSchema } from "@repo/schemas/error-response";
import {
  createTagSchema,
  tagIdSchema,
  tagListSchema,
  tagSchema,
  updateTagSchema,
} from "@repo/schemas/tag";

const content = <Schema extends z.ZodType>(schema: Schema) => ({ "application/json": { schema } });
const error = (description: string) => ({ description, content: content(errorResponseSchema) });
const security = [{ firebaseBearer: [] }];
const common = {
  401: error("Missing or invalid ID token"),
  403: error("Valid ID token for another user"),
  503: error("Authentication or tag storage unavailable"),
};
const invalid = error("Invalid tag input");
const missing = error("Tag not found");
const conflict = error("Tag name already exists");
const params = z.object({ tagId: tagIdSchema });

export const listTagsOperation = createRoute({
  method: "get",
  path: "/tags",
  operationId: "listTags",
  security,
  responses: {
    200: { description: "Owner tag catalog", content: content(tagListSchema) },
    ...common,
  },
});

export const createTagOperation = createRoute({
  method: "post",
  path: "/tags",
  operationId: "createTag",
  security,
  request: { body: { required: true, content: content(createTagSchema) } },
  responses: {
    201: { description: "Created tag", content: content(tagSchema) },
    400: invalid,
    409: conflict,
    ...common,
  },
});

export const updateTagOperation = createRoute({
  method: "patch",
  path: "/tags/{tagId}",
  operationId: "updateTag",
  security,
  request: { params, body: { required: true, content: content(updateTagSchema) } },
  responses: {
    200: { description: "Updated tag", content: content(tagSchema) },
    400: invalid,
    404: missing,
    409: conflict,
    ...common,
  },
});

export const deleteTagOperation = createRoute({
  method: "delete",
  path: "/tags/{tagId}",
  operationId: "deleteTag",
  security,
  request: { params },
  responses: { 204: { description: "Deleted tag" }, 400: invalid, 404: missing, ...common },
});
