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
 * Each link's accessible name is its label alone, so the numbering stays visual.
 */
export function Navigation({ open, onSelect }: { open: boolean; onSelect: () => void }) {
  return (
    <nav
      id="navigation"
      aria-label="Primary"
      data-slot="navigation"
      data-open={open || undefined}
      className={cn(
        // No mobile margin: it would offset the fixed overlay below the header.
        "flex-col gap-1 lg:mt-9",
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
            className="group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.95rem] font-medium transition-colors hover:bg-sidebar-accent aria-[current=page]:bg-sidebar-primary aria-[current=page]:text-sidebar-primary-foreground max-lg:py-3.5 max-lg:text-xl"
          >
            <span
              aria-hidden="true"
              className="eyebrow w-5 text-muted-foreground transition-colors group-hover:text-sidebar-foreground group-aria-[current=page]:text-sidebar-primary-foreground/70"
            >
              {String(index + 1).padStart(2, "0")}
            </span>
            <Icon aria-hidden="true" className="size-[18px] max-lg:size-5" />
            {label}
          </Link>
        </div>
      ))}
    </nav>
  );
}
