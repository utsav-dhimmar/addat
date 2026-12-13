import { createFileRoute } from "@tanstack/react-router";

/** Critical route definition; the view is loaded from `habits.lazy.tsx`. */
export const Route = createFileRoute("/_protected/habits")({});
