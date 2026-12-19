import { Link } from "@tanstack/react-router";
import { Activity, CalendarDays, CircleCheckBig, Home, Info, Tags } from "lucide-react";
import { cn } from "@repo/ui/lib/utils";

const destinations = [
  { to: "/", label: "Home", Icon: Home },
  { to: "/habits", label: "Habits", Icon: CircleCheckBig },
  { to: "/planner", label: "Planner", Icon: CalendarDays },
  { to: "/tags", label: "Tags", Icon: Tags },
  { to: "/about", label: "About", Icon: Info },
  { to: "/status", label: "Status", Icon: Activity },
] as const;

/** The index of the first secondary destination; a rule separates the two groups. */
const SECONDARY = 4;

/**
 * One set of exact links shared by the rail and the compact menu.
 */
export function Navigation({ open, onSelect }: { open: boolean; onSelect: () => void }) {
  return (
    <nav
      id="navigation"
      aria-label="Primary"
      data-slot="navigation"
      data-open={open || undefined}
      className={cn(
        "flex-col gap-1 max-lg:fixed max-lg:inset-x-0 max-lg:top-16 max-lg:max-h-[calc(100dvh-4rem)] max-lg:border-b max-lg:shadow-md max-lg:overflow-y-auto max-lg:bg-sidebar max-lg:p-4 lg:mt-10",
        open ? "flex" : "hidden lg:flex",
      )}
    >
      {destinations.map(({ to, label, Icon }, index) => (
        <div
          key={to}
          className={index === SECONDARY ? "mt-5 border-t border-sidebar-border pt-5" : undefined}
        >
          <Link
            to={to}
            data-slot="nav-item"
            activeOptions={{ exact: true, includeSearch: false }}
            onClick={(event) => {
              if (
                event.button === 0 &&
                !event.metaKey &&
                !event.ctrlKey &&
                !event.shiftKey &&
                !event.altKey
              )
                onSelect();
            }}
            className="flex min-h-12 items-center gap-3 rounded-lg px-3 text-base font-medium hover:bg-sidebar-accent aria-[current=page]:bg-sidebar-primary aria-[current=page]:font-semibold aria-[current=page]:text-sidebar-primary-foreground lg:min-h-11 lg:text-[0.9375rem]"
          >
            <Icon aria-hidden="true" className="size-5" />
            {label}
          </Link>
        </div>
      ))}
    </nav>
  );
}
