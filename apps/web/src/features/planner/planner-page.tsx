import { lazy, useState, useRef } from "react";
import { useBlocker } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Plus, Pencil } from "lucide-react";
import { Button } from "@repo/ui/components/button";
import { weekDates, weekMonday } from "@repo/domain/iso-week";
import { dateSchema, firstPlannerDate, lastPlannerDate } from "@repo/schemas/planner";
import type { PlannerWrite } from "@repo/schemas/planner";
import { PlannerHeading, discard } from "@/features/planner/planner-heading";
import type { Draft } from "@/features/planner/milestone-editor";
import { useMilestoneSave, useYear } from "@/features/planner/milestone-queries";
import { useVerifiedSession } from "@/features/auth/access-gate";
import { useWeek, usePlannerSave } from "@/features/planner/planner-queries";
import { PlannerDays, newTask, Templates } from "@/features/planner/planner-days";
import { PlannerEditor } from "@/features/planner/planner-editor";
import { DeferredPanel } from "@/shared/deferred-panel";

const YearPanel = lazy(() => import("@/features/planner/year-panel"));

const range = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** Remember both selections for this visit. Only the visible panel observes its queries. */
export function PlannerPage() {
  const [view, setView] = useState<"Week" | "Year">("Week");
  const [monday, setMonday] = useState<string>();
  const [year, setYear] = useState<string>();
  const [switched, setSwitched] = useState(false);
  return view === "Week" ? (
    <WeekPanel
      initial={monday}
      focusView={switched}
      change={(selection) => {
        setMonday(selection);
        setSwitched(true);
        setView("Year");
      }}
    />
  ) : (
    <YearController
      initial={year}
      change={(selection) => {
        setYear(selection);
        setView("Week");
      }}
    />
  );
}

/** Starts the active Year read independently of the presentation download. */
function YearController({
  initial,
  change,
}: {
  initial: string | undefined;
  change: (selection: string | undefined) => void;
}) {
  const session = useVerifiedSession();
  const query = useYear(session, initial);
  const mutation = useMilestoneSave(session, query.selected ?? "");
  const [draft, setDraft] = useState<Draft>();
  useBlocker({
    shouldBlockFn: () => !session.signal.aborted && !discard(),
    disabled: !draft,
    enableBeforeUnload: !!draft,
  });
  return (
    <section className="grid min-w-0 grid-cols-1 gap-6 md:grid-cols-[1fr_auto]">
      <PlannerHeading
        view="Year"
        label={query.selected ?? "Yearly"}
        busy={mutation.isPending}
        focusView
        change={() => {
          if (!draft || discard()) change(query.selected);
        }}
      />
      <DeferredPanel pending="Loading Year view…" failed="Could not load the Year view.">
        <YearPanel query={query} mutation={mutation} draft={draft} setDraft={setDraft} />
      </DeferredPanel>
    </section>
  );
}

function WeekPanel({
  initial,
  focusView,
  change,
}: {
  initial: string | undefined;
  focusView: boolean;
  change: (selection: string | undefined) => void;
}) {
  const session = useVerifiedSession();
  const { plan, error, retry, select, selected } = useWeek(session, initial);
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PlannerHeading
          view="Week"
          label={plan?.label ?? "Weekly"}
          busy={mutation.isPending}
          focusView={focusView}
          change={() => {
            if (!draft || discard()) change(selected);
          }}
        />
        {plan && (
          <div className="flex max-w-full flex-wrap items-center gap-2">
            <Button
              size="icon"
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
              size="icon"
              aria-label="Next week"
              disabled={plan.dates[6] === lastPlannerDate}
              onClick={() => navigate(weekDates(plan.monday, 1)[0])}
            >
              <ChevronRight />
            </Button>
            <label className="flex max-w-full items-center gap-2 text-sm">
              <span className="shrink-0">Jump to date</span>
              <input
                type="date"
                className="planner-input max-w-44 flex-1"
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
                session={session}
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
          <div className="grid min-w-0 divide-y overflow-hidden rounded-xl border bg-card sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:divide-x sm:divide-y-0">
            {(["focus", "notes"] as const).map((field) => {
              const focus = field === "focus",
                label = focus ? "Focus of the Week" : "Weekly notes";
              return (
                <div
                  key={field}
                  className={
                    "relative min-w-0 px-4 pb-4 pt-1 hover:bg-muted sm:px-5 " +
                    (focus ? "bg-neel/50" : "")
                  }
                >
                  <button
                    type="button"
                    aria-label={"Edit " + label}
                    className="flex h-11 w-full items-center justify-between gap-2 text-sm font-semibold after:absolute after:inset-0"
                    onClick={() =>
                      start({
                        kind: "text",
                        id: plan.monday,
                        value: { revision: plan.text.revision, [field]: plan.text[field] },
                      })
                    }
                  >
                    {label}
                    <Pencil aria-hidden size={15} className="text-muted-foreground" />
                  </button>
                  <span
                    className={
                      "block whitespace-pre-wrap " +
                      (plan.text[field] ? "text-base" : "text-base text-muted-foreground")
                    }
                  >
                    {plan.text[field] || (focus ? "Set a priority" : "Add notes for this week")}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>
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
          <PlannerDays plan={plan} start={start} session={session} />
          <Templates plan={plan} start={start} session={session} />
        </>
      )}
    </section>
  );
}
