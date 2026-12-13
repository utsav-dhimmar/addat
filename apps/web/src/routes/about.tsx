import { createFileRoute } from "@tanstack/react-router";
import { Badge } from "@repo/ui/components/badge";
import { PageHeader } from "@/layout/page-header";
import { BrandMark } from "@/layout/brand";
import { stagger } from "@/layout/motion";

/** Public description of the application. */
export const Route = createFileRoute("/about")({
  component: AboutPage,
});

const areas = [
  {
    name: "Habits",
    state: "Available",
    detail: "Mark a habit done or record a quantity toward a daily target.",
  },
  {
    name: "Tags",
    state: "Available",
    detail: "Create and edit names and colors in the tag catalog.",
  },
  { name: "Planner", state: "Preview", detail: "Weekly and yearly planning." },
  {
    name: "Streaks & heatmaps",
    state: "Still to come",
    detail: "Weekly plans, streaks and yearly heatmaps.",
  },
] as const;

function AboutPage() {
  return (
    <section className="flex flex-col gap-10">
      <PageHeader title="About" eyebrow="The ledger" />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
        <div
          className="reveal flex flex-col gap-5 text-lg leading-relaxed text-muted-foreground"
          style={stagger(1)}
        >
          <p>
            <strong className="font-semibold text-foreground">
              Addat is a private habit tracker for one person.
            </strong>{" "}
            Mark a habit done or record a quantity toward a daily target. You can correct earlier
            entries and archive a habit without losing its history.
          </p>
          <p>
            Create and edit names and colors in the tag catalog. The Planner is a preview. Weekly
            plans, streaks and yearly heatmaps are still to come.
          </p>
          <p className="eyebrow flex items-center gap-3 text-muted-foreground">
            <BrandMark className="size-8 text-primary" />
            One owner · One ledger · One year
          </p>
        </div>
        <div className="reveal" style={stagger(2)}>
          <h2 className="eyebrow text-muted-foreground">What’s inside</h2>
          <ul className="mt-3 border-b border-border">
            {areas.map((area) => (
              <li
                key={area.name}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-5 gap-y-1.5 border-t border-border py-4"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">{area.name}</p>
                  <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
                    {area.detail}
                  </p>
                </div>
                <Badge variant={area.state === "Available" ? "default" : "outline"}>
                  {area.state}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
