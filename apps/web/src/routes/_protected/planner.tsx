import { createFileRoute } from "@tanstack/react-router";
import { PlannerPage } from "@/features/planner/planner-page";

/** Protected route for the planner placeholder. */
export const Route = createFileRoute("/_protected/planner")({
  component: PlannerPage,
});
