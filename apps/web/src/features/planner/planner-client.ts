import { apiPath, requestWithAccess } from "@/shared/http/request";
import type { VerifiedSession } from "@/features/auth/auth.types";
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

/** Load a single week. Omit the date to follow the API's owner calendar. */
export function readWeek(session: VerifiedSession, signal: AbortSignal, date?: string) {
  return requestWithAccess(
    session,
    apiPath("/api/planner/week" + (date ? "?date=" + dateSchema.parse(date) : "")),
    { signal, parse: (b) => planSchema.parse(b) },
  );
}

/** Validate both the target and payload before sending an owner write. */
export async function sendChange(session: VerifiedSession, w: PlannerWrite) {
  const send = async (method: "PUT" | "PATCH", path: string, body: object) => {
    await requestWithAccess(session, apiPath("/api/planner/" + path), {
      method,
      body,
      parse: (b) => resultSchema.parse(b),
    });
  };
  switch (w.kind) {
    case "text":
      return send("PATCH", "weeks/" + mondaySchema.parse(w.id), editTextSchema.parse(w.value));
    case "task":
      return send("PUT", "tasks/" + taskIdSchema.parse(w.id), saveTaskSchema.parse(w.value));
    case "delete": {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(deleteQuerySchema.parse(w.value)))
        if (value !== undefined) params.set(key, value);
      return requestWithAccess(
        session,
        apiPath("/api/planner/tasks/" + taskIdSchema.parse(w.id) + "?" + params),
        { method: "DELETE", empty: true },
      );
    }
    case "create":
      return send(
        "PUT",
        "templates/" + uuidSchema.parse(w.id),
        createTemplateSchema.parse(w.value),
      );
    case "schedule":
      return send(
        "PATCH",
        "templates/" + uuidSchema.parse(w.id),
        scheduleEditSchema.parse(w.value),
      );
    case "occurrence":
      return send(
        "PUT",
        "templates/" + uuidSchema.parse(w.id) + "/occurrences/" + dateSchema.parse(w.date),
        occurrenceEditSchema.parse(w.value),
      );
  }
}
