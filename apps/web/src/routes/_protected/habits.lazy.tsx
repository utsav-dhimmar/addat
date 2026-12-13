import { createLazyFileRoute } from "@tanstack/react-router";
import { HabitsPage } from "@/features/habits/habits-page";

/** Lazily loaded habit tracker chunk. */
export const Route = createLazyFileRoute("/_protected/habits")({
  component: HabitsPage,
});
