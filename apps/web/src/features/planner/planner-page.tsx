import { useState, useRef } from "react";
import { useBlocker } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Plus, Pencil } from "lucide-react";
import { Button } from "@repo/ui/components/button";
import { weekDates, weekMonday } from "@repo/domain/iso-week";
import { dateSchema, firstPlannerDate, lastPlannerDate } from "@repo/schemas/planner";
import type { PlannerWrite } from "@repo/schemas/planner";
import { PageHeader } from "@/layout/page-header";
import { useVerifiedSession } from "@/features/auth/access-gate";
import { useWeek, usePlannerSave } from "@/features/planner/planner-queries";
import { PlannerDays, newTask, Templates } from "@/features/planner/planner-days";
import { PlannerEditor } from "@/features/planner/planner-editor";

const discard = () => window.confirm("Discard unsaved planner changes?");
const range = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** Weekly spread scoped to the current verified observation. */
export function PlannerPage() {
  const session = useVerifiedSession();
  const { plan, error, retry, select } = useWeek(session);
  const mutation = usePlannerSave(session, plan?.monday ?? "");
  const [quick, setQuick] = useState(false);
  const [draft, setDraft] = useState<PlannerWrite>();
  const origin = useRef<HTMLElement | null>(null);
  useBlocker({
    shouldBlockFn: () => !session.signal.aborted && !discard(),
    disabled: !draft,
    enableBeforeUnload: !!draft,
  });
  function close() {
    setDraft(undefined);
    mutation.reset();
    origin.current?.focus();
  }
  function start(w: PlannerWrite, immediate = false) {
    if (mutation.isPending || (draft && !discard())) return;
    origin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    mutation.reset();
    setQuick(immediate);
    setDraft(w);
    if (immediate) mutation.mutate(w, { onSuccess: close });
  }
  function navigate(date?: string) {
    if (mutation.isPending || (draft && !discard())) return;
    if (date && !dateSchema.safeParse(date).success) return;
    setDraft(undefined);
    mutation.reset();
    select(date ? weekMonday(date) : undefined);
  }
  return (
    <section className="grid min-w-0 grid-cols-1 gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader title="Planner" eyebrow={plan?.label ?? "Weekly"} />
        {plan && (
          <div className="flex max-w-full flex-wrap items-center gap-2">
            <Button
              variant="outline"
              aria-label="Previous week"
              disabled={plan.monday === firstPlannerDate}
              onClick={() => navigate(weekDates(plan.monday, -1)[0])}
            >
              <ChevronLeft />
            </Button>
            <Button variant="outline" onClick={() => navigate()}>
              Today
            </Button>
            <Button
              variant="outline"
              aria-label="Next week"
              disabled={plan.dates[6] === lastPlannerDate}
              onClick={() => navigate(weekDates(plan.monday, 1)[0])}
            >
              <ChevronRight />
            </Button>
            <label className="flex max-w-full flex-wrap items-center gap-2 text-sm">
              Jump to date
              <input
                type="date"
                className="min-w-0 max-w-full rounded-lg border border-ink/25 bg-card px-2 py-1.5"
                min={firstPlannerDate}
                max={lastPlannerDate}
                key={plan.monday}
                onChange={(e) => {
                  if (e.target.validity.valid && e.target.value) navigate(e.target.value);
                }}
              />
            </label>
          </div>
        )}
      </div>
      {error ? (
        <div role="alert">
          Could not refresh this week.{" "}
          <Button variant="outline" onClick={() => void retry()}>
            Retry
          </Button>
        </div>
      ) : (
        !plan && <p role="status">Loading week…</p>
      )}
      {plan && (
        <>
          {draft && quick && mutation.isPending ? (
            <p role="status">Saving…</p>
          ) : (
            draft && (
              <PlannerEditor
                quick={quick}
                plan={plan}
                draft={draft}
                setDraft={(w) => {
                  if (mutation.isError && w.value.revision !== draft.value.revision)
                    mutation.reset();
                  setDraft(w);
                }}
                cancel={close}
                busy={mutation.isPending}
                error={mutation.error}
                save={() => {
                  if (
                    draft.kind !== "schedule" ||
                    draft.value.action !== "stop" ||
                    window.confirm("Stop this template from " + draft.value.date + "?")
                  )
                    mutation.mutate(draft, { onSuccess: close });
                }}
              />
            )
          )}
          <div className="grid min-w-0 overflow-hidden rounded-xl border border-ink/15 bg-card sm:grid-cols-[2fr_3fr]">
            {(["focus", "notes"] as const).map((field) => {
              const focus = field === "focus",
                label = focus ? "Focus of the Week" : "Weekly notes";
              return (
                <button
                  key={field}
                  aria-label={"Edit " + label}
                  className={
                    "cursor-pointer p-5 text-left [overflow-wrap:anywhere] focus-visible:outline-offset-[-4px] sm:p-6 " +
                    (focus ? "bg-desk text-primary-foreground" : "")
                  }
                  onClick={() =>
                    start({
                      kind: "text",
                      id: plan.monday,
                      value: { revision: plan.text.revision, [field]: plan.text[field] },
                    })
                  }
                >
                  <span className="eyebrow mb-4 flex items-center justify-between gap-1">
                    {label}
                    <Pencil
                      aria-hidden
                      size={15}
                      className={focus ? "text-marigold" : "text-primary"}
                    />
                  </span>
                  <span
                    className={
                      "block whitespace-pre-wrap " +
                      (focus ? "font-display text-2xl leading-tight" : "text-base")
                    }
                  >
                    {plan.text[field] || (focus ? "Set a priority" : "Add notes for this week")}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl sm:text-3xl">
              {range.formatRange(new Date(plan.monday), new Date(plan.dates[6] ?? plan.monday))}
            </h2>
            <Button
              onClick={() =>
                start(newTask(plan.dates.includes(plan.today) ? plan.today : plan.monday))
              }
            >
              <Plus />
              Add task
            </Button>
          </div>
          <PlannerDays plan={plan} start={start} />
          <Templates plan={plan} start={start} />
        </>
      )}
    </section>
  );
}
