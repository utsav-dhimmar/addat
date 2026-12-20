import type { Milestone, MilestoneYear } from "@repo/schemas/milestone";

/** Both the count and the overdue labels use the same confirmed year. */
export function milestoneProgress({ milestones, today }: MilestoneYear) {
  const rows = milestones.toSorted((a, b) => {
    if (a.targetDate === b.targetDate) return a.id.localeCompare(b.id);
    if (!a.targetDate) return 1;
    if (!b.targetDate) return -1;
    return a.targetDate < b.targetDate ? -1 : 1;
  });
  return {
    rows,
    completed: rows.filter((item) => item.done).length,
    isOverdue: (item: Milestone) =>
      !item.done && item.targetDate !== null && item.targetDate < today,
  };
}
