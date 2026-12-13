import { Link, createRootRoute } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { buttonVariants } from "@repo/ui/components/button";
import { cn } from "@repo/ui/lib/utils";
import { PageHeader } from "@/layout/page-header";
import { stagger } from "@/layout/motion";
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
      <p
        aria-hidden="true"
        className="reveal -ml-1 select-none font-display text-[clamp(7rem,24vw,14rem)] leading-[0.85] text-neel"
      >
        404
      </p>
      <div className="reveal flex flex-col items-start" style={stagger(1)}>
        <PageHeader
          title="Page not found"
          eyebrow="Off the ledger"
          description="The page you are looking for does not exist."
        />
        <Link to="/" data-slot="button" className={cn(buttonVariants(), "mt-6")}>
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          Back to home
        </Link>
      </div>
    </section>
  );
}
