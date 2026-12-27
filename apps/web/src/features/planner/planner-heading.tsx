import { Button } from "@repo/ui/components/button";
import { PageHeader } from "@/layout/page-header";

export const discard = () => window.confirm("Discard unsaved planner changes?");

export function PlannerHeading({
  view,
  label,
  busy,
  focusView,
  change,
}: {
  view: "Week" | "Year";
  label: string;
  busy: boolean;
  focusView: boolean;
  change: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <PageHeader title="Planner" eyebrow={label} />
      <div role="group" aria-label="Planner view" className="flex rounded-xl bg-muted p-1">
        {(["Week", "Year"] as const).map((name) => (
          <Button
            key={name}
            size="sm"
            variant={view === name ? "default" : "ghost"}
            aria-pressed={view === name}
            autoFocus={focusView && view === name}
            disabled={busy}
            onClick={() => {
              if (view !== name) change();
            }}
          >
            {name}
          </Button>
        ))}
      </div>
    </div>
  );
}
