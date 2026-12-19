import { Link, createRootRoute } from "@tanstack/react-router";
import { Home } from "lucide-react";
import { buttonVariants } from "@repo/ui/components/button";
import { cn } from "@repo/ui/lib/utils";
import { PageHeader } from "@/layout/page-header";
import { AppShell } from "@/layout/app-shell";

/** Root shell: shared navigation, main landmark and unknown-path recovery. */
export const Route = createRootRoute({
  component: AppShell,
  notFoundComponent: NotFoundPage,
});

/** Recovery view for paths outside the route tree. */
function NotFoundPage() {
  return (
    <section className="flex flex-col gap-2">
      <p aria-hidden="true" className="select-none text-5xl font-semibold text-desk">
        404
      </p>
      <div className="flex flex-col items-start">
        <PageHeader
          title="Page not found"
          description="The page you are looking for does not exist."
        />
        <Link to="/" data-slot="button" className={cn(buttonVariants(), "mt-6")}>
          <Home data-icon="inline-start" aria-hidden="true" />
          Back to home
        </Link>
      </div>
    </section>
  );
}
