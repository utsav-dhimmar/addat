import { createFileRoute } from "@tanstack/react-router";

/** Critical route definition; the view is loaded from `tags.lazy.tsx`. */
export const Route = createFileRoute("/_protected/tags")({});
