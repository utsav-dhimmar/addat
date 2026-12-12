import { createFileRoute } from "@tanstack/react-router";
import { StatusPage } from "@/features/status/status-page";

/** Public route for the live API status view. */
export const Route = createFileRoute("/status")({
  component: StatusPage,
});
