import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CircleCheckBig,
  Info,
  Tags,
} from "lucide-react";
import { isoWeek } from "@repo/domain/iso-week";
import { Badge } from "@repo/ui/components/badge";
import { buttonVariants } from "@repo/ui/components/button";
import { cn } from "@repo/ui/lib/utils";
import { stagger } from "@/layout/motion";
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
    description: "Weekly and yearly planning is coming soon.",
    soon: true,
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
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:gap-12 xl:grid-cols-[minmax(0,1fr)_minmax(0,29rem)] xl:gap-16">
        <div className="flex flex-col items-start">
          <p className="eyebrow reveal text-muted-foreground">
            {dateLabel} · Week {week} · Day {year.dayOfYear} / {year.daysInYear}
          </p>
          <h2 className="reveal mt-5 font-display text-[clamp(3rem,9vw,4.5rem)] leading-[0.94] tracking-[-0.01em] text-ink lg:text-[clamp(3.5rem,5.6vw,6.5rem)]">
            One day
            <br />
            at a <span className="text-primary">time.</span>
          </h2>
          <p
            className="reveal mt-6 max-w-[42ch] text-lg leading-relaxed text-muted-foreground"
            style={stagger(1)}
          >
            A private yearly ledger for your habits. Record today, correct an earlier day and keep
            the whole year in view.
          </p>
          <Link
            to="/habits"
            data-slot="button"
            className={cn(buttonVariants({ size: "lg" }), "reveal mt-8")}
            style={stagger(3)}
          >
            Track habits
            <ArrowRight data-icon="inline-end" aria-hidden="true" />
          </Link>
        </div>
        <div
          className="reveal mx-auto w-full max-w-[20rem] sm:max-w-[24rem] lg:max-w-none"
          style={stagger(2)}
        >
          <div className="medallion p-4 sm:p-6">
            <YearDial day={day} />
          </div>
        </div>
      </div>

      <section className="mt-14 lg:mt-20" aria-labelledby="workspace-heading">
        <h2 id="workspace-heading" className="eyebrow reveal text-muted-foreground">
          Your workspace
        </h2>
        <ol className="mt-3 border-b border-border">
          {destinations.map(({ to, name, description, icon: Icon, soon }, index) => (
            <li key={to} className="reveal border-t border-border" style={stagger(4 + index)}>
              <Link
                to={to}
                className="group grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-xl py-5 outline-none sm:grid-cols-[2.5rem_auto_minmax(0,1fr)_auto] sm:gap-x-5 sm:py-7"
              >
                <span
                  aria-hidden="true"
                  className="eyebrow self-start pt-2 text-muted-foreground transition-colors group-hover:text-primary"
                >
                  0{index + 1}
                </span>
                <span
                  aria-hidden="true"
                  className="hidden size-12 place-items-center rounded-xl bg-secondary text-ink transition-colors group-hover:bg-primary group-hover:text-primary-foreground sm:grid"
                >
                  <Icon className="size-5" strokeWidth={1.8} />
                </span>
                {/* Block elements keep a space between name and description in the
                    accessible name, whether or not a stylesheet has loaded. */}
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-display text-[2rem] leading-none transition-colors group-hover:text-primary sm:text-[2.5rem]">
                      {name}
                    </span>
                    {soon ? (
                      <Badge aria-hidden="true" variant="outline">
                        Coming soon
                      </Badge>
                    ) : null}
                  </p>
                  <p className="mt-2 max-w-[52ch] text-[0.95rem] leading-relaxed text-muted-foreground">
                    {description}
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className="grid size-10 place-items-center rounded-full border border-ink/20 text-muted-foreground transition-all group-hover:translate-x-0.5 group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground"
                >
                  <ArrowUpRight className="size-[18px]" />
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <footer className="reveal mt-8 flex flex-wrap gap-x-8 gap-y-3" style={stagger(7)}>
        <Link
          to="/about"
          className="flex items-center gap-2 rounded text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
        >
          <Info className="size-4" aria-hidden="true" />
          About this app
        </Link>
        <Link
          to="/status"
          className="flex items-center gap-2 rounded text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
        >
          <Activity className="size-4" aria-hidden="true" />
          View service status
        </Link>
      </footer>
    </section>
  );
}
