import { Link } from "@tanstack/react-router";
import { Home, ListChecks, CalendarDays, Tags, Info, Activity } from "lucide-react";

const destinations = [
  ["/", "Home", Home],
  ["/habits", "Habits", ListChecks],
  ["/planner", "Planner", CalendarDays],
  ["/tags", "Tags", Tags],
  ["/about", "About", Info],
  ["/status", "Status", Activity],
] as const;

/** One set of exact links shared by the sidebar and compact disclosure. */
export function Navigation({ open, onSelect }: { open: boolean; onSelect: () => void }) {
  return (
    <nav
      id="navigation"
      aria-label="Primary"
      className={open ? "grid gap-1" : "hidden gap-1 lg:grid"}
    >
      {destinations.map(([to, label, Icon]) => (
        <div
          key={to}
          className={to === "/about" ? "mt-5 border-t border-sidebar-border pt-5" : undefined}
        >
          <Link
            to={to}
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
            className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-sidebar-accent aria-[current=page]:bg-sidebar-primary aria-[current=page]:text-sidebar-primary-foreground"
          >
            <Icon aria-hidden="true" className="size-4" />
            {label}
          </Link>
        </div>
      ))}
    </nav>
  );
}
