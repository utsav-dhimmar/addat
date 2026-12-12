import { PageHeader } from "@/layout/page-header";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, Info } from "lucide-react";

/** Public landing page with typed links to status and about. */
export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  return (
    <section className="max-w-2xl space-y-5">
      <PageHeader title="Addat" />
      <p className="text-muted-foreground">
        Record today's habits, check past entries and organize your tags. Sign in with your Google
        account to open your private workspace.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          to="/habits"
          className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground hover:bg-primary/90"
        >
          Track habits
        </Link>
        <Link
          to="/status"
          className="inline-flex items-center gap-2 rounded-lg border bg-card px-4 py-2 font-medium hover:bg-accent"
        >
          <Activity className="size-4" aria-hidden="true" />
          View service status
        </Link>
        <Link
          to="/about"
          className="inline-flex items-center gap-2 rounded-lg border bg-card px-4 py-2 font-medium hover:bg-accent"
        >
          <Info className="size-4" aria-hidden="true" />
          About this app
        </Link>
      </div>
    </section>
  );
}
