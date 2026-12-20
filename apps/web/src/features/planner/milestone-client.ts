import {
  milestoneYearSchema,
  milestoneParamsSchema,
  yearSchema,
  saveMilestoneSchema,
  removeMilestoneSchema,
  milestoneResultSchema,
} from "@repo/schemas/milestone";
import type { SaveMilestone } from "@repo/schemas/milestone";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { apiPath, requestWithAccess } from "@/shared/http/request";

const base = "/api/planner/milestones";
export type MilestoneWrite = { id: string; value: SaveMilestone } | { id: string; remove: number };

/** Reject a response for the wrong year before it can seed the selected cache. */
export function readYear(session: VerifiedSession, signal: AbortSignal, year?: string) {
  return requestWithAccess(
    session,
    apiPath(year === undefined ? base : base + "?year=" + yearSchema.parse(year)),
    {
      signal,
      parse: (body) => {
        const result = milestoneYearSchema.parse(body);
        if (result.year !== (year ?? result.today.slice(0, 4)))
          throw Error("Unexpected milestone year");
        return result;
      },
    },
  );
}

/** Keep the caller's original UUID and revision across transport retries. */
export async function writeMilestone(session: VerifiedSession, change: MilestoneWrite) {
  const { milestoneId } = milestoneParamsSchema.parse({ milestoneId: change.id });
  const path = base + "/" + milestoneId;
  if ("remove" in change) {
    const query = removeMilestoneSchema.parse({ revision: String(change.remove) });
    await requestWithAccess(session, apiPath(path + "?revision=" + query.revision), {
      method: "DELETE",
      empty: true,
    });
    return null;
  }
  const body = saveMilestoneSchema.parse(change.value);
  const result = await requestWithAccess(session, apiPath(path), {
    method: "PUT",
    body,
    parse: (value) => milestoneResultSchema.parse(value),
  });
  return { ...body, id: change.id, revision: result.revision };
}
