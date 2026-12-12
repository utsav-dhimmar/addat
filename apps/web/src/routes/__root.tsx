import { PageHeader } from "@/layout/page-header";
import { Link, createRootRoute } from "@tanstack/react-router";
import { Compass } from "lucide-react";
import { AppShell } from "@/layout/app-shell";

/** Root shell: shared navigation, main landmark and unknown-path recovery. */
export const Route = createRootRoute({
  component: AppShell,
  notFoundComponent: NotFoundPage,
});

/** Recovery view for paths outside the route tree. */
function NotFoundPage() {
  return (
    <section className="max-w-2xl space-y-5">
      <Compass className="size-10 text-muted-foreground" aria-hidden="true" />
      <PageHeader title="Page not found" />
      <p className="text-muted-foreground">The page you are looking for does not exist.</p>
      <Link
        to="/"
        className="inline-block rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground hover:bg-primary/90"
      >
        Back to home
      </Link>
    </section>
  );
}
