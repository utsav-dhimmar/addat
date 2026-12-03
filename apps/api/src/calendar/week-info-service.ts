import { isoWeek } from "@repo/domain/iso-week";
import type { WeekInfoQuery, WeekInfoResponse } from "@repo/schemas/week-info";

export function resolveWeekInfo({ date }: WeekInfoQuery): WeekInfoResponse {
  return { date, ...isoWeek(date) };
}
