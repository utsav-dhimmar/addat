import { PageHeader } from "@/layout/page-header";
import { Badge } from "@repo/ui/components/badge";
import { stagger } from "@/layout/motion";
import { useVerifiedSession } from "@/features/auth/access-gate";

/** The columns of the weekly spread the Planner will render. Decorative until it ships. */
const weekdays = [
  { id: "mon", label: "Mon" },
  { id: "tue", label: "Tue" },
  { id: "wed", label: "Wed" },
  { id: "thu", label: "Thu" },
  { id: "fri", label: "Fri" },
  { id: "sat", label: "Sat" },
  { id: "sun", label: "Sun" },
] as const;

/** Route page for the signed-in planner placeholder. */
export function PlannerPage() {
  useVerifiedSession();
  return (
    <section className="flex flex-col gap-8">
      <PageHeader
        title="Planner"
        eyebrow="Weekly & yearly"
        description="Weekly and yearly planning are coming soon."
      />
      {/* A wireframe of the planned spread: it shows the shape, and nothing in it is interactive. */}
      <div
        aria-hidden="true"
        className="reveal rounded-2xl bg-card p-5 ring-1 ring-foreground/10 sm:p-7"
        style={stagger(1)}
      >
        <div className="flex items-center justify-between gap-4">
          <p className="eyebrow text-muted-foreground">The weekly spread</p>
          <Badge variant="outline">In the works</Badge>
        </div>
        <div className="mt-5 rounded-xl bg-neel/60 p-4 sm:p-5">
          <p className="eyebrow text-primary">Focus of the week</p>
          <div className="mt-3 h-2.5 w-2/3 rounded-full bg-primary/20" />
          <div className="mt-2 h-2.5 w-1/3 rounded-full bg-primary/15" />
        </div>
        <div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2.5">
          {weekdays.map((day) => (
            <div
              key={day.id}
              className="flex min-h-24 flex-col gap-2 rounded-lg border border-border p-1.5 sm:min-h-36 sm:p-2.5"
            >
              <span className="eyebrow text-muted-foreground">{day.label}</span>
              <div className="h-1.5 rounded-full bg-ink/10" />
              <div className="h-1.5 w-2/3 rounded-full bg-ink/10" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
