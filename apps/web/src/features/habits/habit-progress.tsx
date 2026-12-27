import { lastEligibleDate, habitStreaks } from "@repo/domain/habit-streaks";
import type { HabitPeriod } from "@repo/domain/habit-streaks";
import type { HistoryRange, HabitSummary } from "@repo/schemas/habit";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Spinner } from "@repo/ui/components/spinner";
import { ChevronRight } from "lucide-react";
import { lazy, useId, useMemo, useState } from "react";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { useHabitProgressHistory, useHabitRollover } from "@/features/habits/habit-queries";
import { DeferredPanel } from "@/shared/deferred-panel";

const HabitHeatmap = lazy(() => import("@/features/habits/habit-heatmap"));

/** One streak count beneath its name. */
function StreakFigure({ label, count }: { label: string; count: number }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-3xl font-semibold leading-none tabular-nums">
        {count}
        <span className="ml-1.5 font-sans text-sm text-muted-foreground">
          {count === 1 ? "day" : "days"}
        </span>
      </dd>
    </div>
  );
}

/**
 * Reads the selected habit's whole history once, from its start date through
 * its archive date or the API's today. Streaks and the heatmap both derive
 * from that one confirmed snapshot, so they can never disagree. Loading and
 * failure never read as an empty history, and daily logging goes on regardless.
 */
function ProgressPanel({
  id,
  habit,
  today,
  session,
}: {
  id: string;
  habit: HabitSummary;
  today: string;
  session: VerifiedSession;
}) {
  const period = useMemo<HabitPeriod>(
    () => ({ startDate: habit.startDate, today, archivedDate: habit.archivedDate }),
    [habit.startDate, habit.archivedDate, today],
  );
  // The end date is part of the query key, so a new owner date selects a new read.
  const range = useMemo<HistoryRange>(
    () => ({ from: period.startDate, to: lastEligibleDate(period) }),
    [period],
  );
  const history = useHabitProgressHistory(session, habit.id, range);
  const rollover = useHabitRollover(session);
  const data = history.data;
  // A placeholder covers only the previous range. Scoring it against the new
  // date would mark the unread day missing until the request completes.
  const [confirmedPeriod, setConfirmedPeriod] = useState(period);
  if (data && !history.isPlaceholderData && confirmedPeriod !== period) {
    setConfirmedPeriod(period);
  }
  const displayedPeriod = history.isPlaceholderData ? confirmedPeriod : period;
  const streaks = data && habitStreaks(data, displayedPeriod);
  return (
    <div id={id} className="mt-5 flex min-w-0 flex-col gap-5">
      {rollover.stalled ? (
        <Alert role="status">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            Could not confirm today&rsquo;s date. Streaks may be out of date.
            <Button variant="outline" size="sm" onClick={rollover.retry}>
              Retry date
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {history.isPlaceholderData ? <p role="status">Refreshing progress…</p> : null}
      {history.isPending ? (
        <>
          <p role="status" className="flex items-center gap-2 text-muted-foreground">
            <Spinner aria-hidden="true" /> Loading progress…
          </p>
          <Skeleton aria-hidden="true" className="h-48 rounded-xl" />
        </>
      ) : null}
      {history.isError ? (
        <Alert role="alert" variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            Could not load progress.
            <Button variant="outline" size="sm" onClick={history.retry}>
              Retry progress
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {streaks && data ? (
        <>
          <dl className="flex flex-wrap gap-x-12 gap-y-4">
            <StreakFigure
              label={habit.archivedDate ? "Final streak" : "Current streak"}
              count={streaks.current}
            />
            <StreakFigure label="Longest streak" count={streaks.longest} />
          </dl>
        </>
      ) : null}
      <DeferredPanel
        pending={history.isPending ? null : "Loading heatmap…"}
        failed="Could not load the heatmap."
      >
        <HabitHeatmap period={displayedPeriod} entries={data} />
      </DeferredPanel>
    </div>
  );
}

/**
 * The selected habit's lifetime streaks and yearly heatmap inside History.
 * Nothing is read until the owner expands it, and collapsing unmounts the
 * reads and the owner-date schedule with them. History keys its detail by
 * habit, so the section also resets whenever the selection changes.
 */
export function HabitProgress({
  habit,
  today,
  session,
}: {
  habit: HabitSummary;
  today: string;
  session: VerifiedSession;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <div>
      <Button
        variant="ghost"
        aria-expanded={open}
        aria-controls={open ? `${id}-panel` : undefined}
        onClick={() => setOpen(!open)}
      >
        <ChevronRight
          data-icon="inline-start"
          aria-hidden="true"
          className={open ? "rotate-90" : undefined}
        />
        Streaks and heatmap
      </Button>
      {open ? (
        <ProgressPanel id={`${id}-panel`} habit={habit} today={today} session={session} />
      ) : null}
    </div>
  );
}
