import { PageHeader } from "@/layout/page-header";
import { createFileRoute } from "@tanstack/react-router";

/** Public description of the application. */
export const Route = createFileRoute("/about")({
  component: AboutPage,
});

function AboutPage() {
  return (
    <section className="max-w-2xl space-y-5">
      <PageHeader title="About" />
      <p className="text-muted-foreground">
        Addat is a private habit tracker for one person. Mark a habit done or record a quantity
        toward a daily target. You can correct earlier entries and archive a habit without losing
        its history.
      </p>
      <p className="text-muted-foreground">
        Create and edit names and colors in the tag catalog. The Planner is a preview. Weekly plans,
        streaks and yearly heatmaps are still to come.
      </p>
    </section>
  );
}
