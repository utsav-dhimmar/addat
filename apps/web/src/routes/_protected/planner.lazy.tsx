import { createLazyFileRoute } from "@tanstack/react-router";
import { PlannerPage } from "@/features/planner/planner-page";
export const Route = createLazyFileRoute("/_protected/planner")({ component: PlannerPage });
