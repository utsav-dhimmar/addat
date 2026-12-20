import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, ChevronRight, CalendarDays, CircleCheckBig, Info, Tags } from "lucide-react";
import { isoWeek } from "@repo/domain/iso-week";
import { Badge } from "@repo/ui/components/badge";
import { buttonVariants } from "@repo/ui/components/button";
import { cn } from "@repo/ui/lib/utils";
import { YearDial } from "@/layout/year-dial";
import { useLocalDay } from "@/shared/local-day";
import { yearProgress } from "@/shared/year-progress";

export const Route = createFileRoute("/")({
  component: HomePage,
});

const destinations = [
  {
    to: "/habits",
    name: "Habits",
    icon: CircleCheckBig,
    description: "Log daily habits and review past entries.",
    soon: false,
  },
  {
    to: "/planner",
    name: "Planner",
    icon: CalendarDays,
    description: "Plan your week and track yearly milestones.",
    soon: false,
  },
  {
    to: "/tags",
    name: "Tags",
    icon: Tags,
    description: "Create and organize your color-coded tags.",
    soon: false,
  },
] as const;

function HomePage() {
  const day = useLocalDay();
  const year = yearProgress(day.year, day.month, day.day);
  const week = isoWeek(day.iso).weekNumber;
  const date = new Date(day.year, day.month - 1, day.day);
  const dateLabel = date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <section>
      <h1 className="sr-only">Addat Home</h1>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 sm:mb-7">
        <time dateTime={day.iso} className="text-xl font-semibold tracking-tight sm:text-3xl">
          {dateLabel}
        </time>
        <div className="flex gap-3 text-sm text-muted-foreground">
          <span>Week {week}</span>
          <span className="border-l pl-3">
            Day {year.dayOfYear} / {year.daysInYear}
          </span>
        </div>
      </div>
      <div className="grid items-center gap-4 rounded-2xl bg-desk p-6 text-primary-foreground sm:grid-cols-[minmax(0,1fr)_minmax(0,38%)] sm:px-8 lg:px-10">
        <div>
          <h2 className="text-[1.75rem] font-semibold leading-tight tracking-tight sm:text-4xl">
            One day at a time.
          </h2>
          <p className="mt-3 max-w-[46ch] leading-relaxed text-primary-foreground/85">
            A private yearly ledger for your habits. Record today, correct an earlier day and keep
            the whole year in view.
          </p>
          <Link
            to="/habits"
            data-slot="button"
            className={cn(
              buttonVariants({ size: "lg" }),
              "mt-6 bg-marigold text-ink hover:bg-marigold/90 focus-visible:outline-primary-foreground",
            )}
          >
            <CircleCheckBig aria-hidden="true" /> Track habits
          </Link>
        </div>
        <YearDial day={day} className="mx-auto hidden max-w-72 sm:block" />
      </div>
      <section className="mt-8 sm:mt-10" aria-labelledby="workspace-heading">
        <h2 id="workspace-heading">Your workspace</h2>
        <ol className="ledger mt-3 border-y">
          {destinations.map(({ to, name, description, icon: Icon, soon }) => (
            <li key={to}>
              <Link
                to={to}
                className="group flex min-w-0 items-center gap-4 rounded-lg py-4 hover:bg-muted sm:px-4 sm:py-5"
              >
                <Icon className="size-5 shrink-0 text-primary" aria-hidden="true" />
                <div className="min-w-0 flex-1 sm:grid sm:grid-cols-[8rem_minmax(0,1fr)] sm:items-center">
                  <p className="font-semibold">
                    {name}
                    {soon ? (
                      <Badge variant="outline" aria-hidden="true">
                        Coming soon
                      </Badge>
                    ) : null}
                  </p>
                  <p className="text-sm text-muted-foreground sm:text-base">{description}</p>
                </div>
                <ChevronRight
                  className="size-5 shrink-0 text-muted-foreground group-hover:text-primary"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ol>
      </section>
      <YearDial
        day={day}
        className="mx-auto mt-6 max-w-56 rounded-full bg-desk p-3 text-primary-foreground sm:hidden"
      />
      <footer className="mt-5 flex flex-wrap gap-x-6 gap-y-1">
        <Link
          to="/about"
          className="flex min-h-12 items-center gap-2 rounded text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
        >
          <Info className="size-4" aria-hidden="true" />
          About this app
        </Link>
        <Link
          to="/status"
          className="flex min-h-12 items-center gap-2 rounded text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
        >
          <Activity className="size-4" aria-hidden="true" />
          View service status
        </Link>
      </footer>
    </section>
  );
}
