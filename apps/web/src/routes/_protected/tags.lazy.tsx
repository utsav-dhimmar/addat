import { createLazyFileRoute } from "@tanstack/react-router";
import { TagsPage } from "@/features/tags/tags-page";

/** Lazily loaded tag catalog chunk. */
export const Route = createLazyFileRoute("/_protected/tags")({
  component: TagsPage,
});
