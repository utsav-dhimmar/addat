import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardHeader } from "@repo/ui/components/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Progress } from "@repo/ui/components/progress";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Spinner } from "@repo/ui/components/spinner";
import { CircleCheckBig } from "lucide-react";
import type { HabitSummary, SavedHabitEntry } from "@repo/schemas/habit";
import type { VerifiedSession } from "@/features/auth/auth.types";
import {
  entryState,
  entryStatusLabel,
  formatHabitDate,
  formatTarget,
} from "@/features/habits/habit-display";
import { CreateHabitForm, HabitValueForm } from "@/features/habits/habit-forms";
import { HabitHistory } from "@/features/habits/habit-history";
import { EntryStamp } from "@/features/habits/habit-stamp";
import { useHabits } from "@/features/habits/habit-queries";
import { stagger } from "@/layout/motion";

/** The row of a habit that is still being logged: stamp, name, status and its entry control. */
function TodayRow({
  habit,
  date,
  entry,
  session,
  step,
}: {
  habit: HabitSummary;
  date: string;
  entry: SavedHabitEntry | undefined;
  session: VerifiedSession;
  step: number;
}) {
  return (
    <li className="reveal" style={stagger(step)}>
      <Card role="region" aria-label={habit.name}>
        <div className="flex flex-col gap-4 px-4 sm:flex-row sm:items-center sm:gap-6 sm:px-5">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            <EntryStamp state={entryState(entry)} />
            <div className="min-w-0">
              <h3 className="text-lg leading-snug font-semibold wrap-anywhere">{habit.name}</h3>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted-foreground">
                <span role="status">{entryStatusLabel(entry)}</span>
                {habit.type === "quantity" ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Target {formatTarget(habit.target)}</span>
                  </>
                ) : null}
              </p>
            </div>
          </div>
          <HabitValueForm key={date} habit={habit} date={date} entry={entry} session={session} />
        </div>
      </Card>
    </li>
  );
}

/** Placeholder rows shown only while the first read is in flight. */
function TodaySkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <p role="status" className="flex items-center gap-2 text-muted-foreground">
        <Spinner aria-hidden="true" /> Loading habits…
      </p>
      <div aria-hidden="true" className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  );
}

/** Today's habits, creation and history beneath one verified session. */
export function HabitBoard({ session }: { session: VerifiedSession }) {
  const list = useHabits(session);
  const data = list.data;
  const entries = new Map(
    (data?.todayEntries ?? []).map((entry) => [entry.habitId, entry] as const),
  );
  const active = data?.habits.filter((habit) => habit.archivedDate === null) ?? [];
  const complete = active.filter((habit) => entries.get(habit.id)?.complete).length;
  const percent = active.length ? Math.round((complete / active.length) * 100) : 0;
  return (
    <>
      {list.isPending ? <TodaySkeleton /> : null}
      {list.isError ? (
        <Alert role="alert" variant="destructive" className="reveal">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            Could not load habits.
            <Button variant="outline" size="sm" onClick={list.retry}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {data ? (
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-10">
          <section aria-labelledby="today-heading" className="flex min-w-0 flex-col gap-5">
            <div className="reveal flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
              <h2 id="today-heading" className="font-display text-[2rem] leading-none">
                Today
              </h2>
              <p className="eyebrow flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
                <time dateTime={data.today}>{formatHabitDate(data.today)}</time>
                <span className="rounded-full bg-secondary px-2.5 py-1 text-foreground">
                  {data.timeZone}
                </span>
              </p>
            </div>
            {active.length ? (
              <div className="reveal" style={stagger(1)}>
                <div className="flex items-baseline justify-between gap-4">
                  <p className="text-sm font-medium">
                    {complete} of {active.length} complete
                  </p>
                  <p className="eyebrow text-muted-foreground">{percent}%</p>
                </div>
                <Progress
                  value={percent}
                  aria-label="Habits complete today"
                  aria-valuetext={`${complete} of ${active.length} habits complete`}
                  className="mt-2.5 gap-0"
                  trackClassName="h-2 bg-neel"
                  indicatorClassName="bg-marigold"
                />
              </div>
            ) : null}
            {active.length === 0 ? (
              <Empty className="reveal rounded-2xl border border-dashed border-ink/25 bg-card py-12">
                <EmptyHeader>
                  <EmptyMedia
                    variant="icon"
                    className="size-12 rounded-full bg-neel text-primary [&_svg:not([class*='size-'])]:size-5"
                  >
                    <CircleCheckBig aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle className="text-xl">No active habits</EmptyTitle>
                  <EmptyDescription>
                    Create your first habit to open today’s ledger.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <ul className="flex flex-col gap-3">
                {active.map((habit, index) => (
                  <TodayRow
                    key={habit.id}
                    habit={habit}
                    date={data.today}
                    entry={entries.get(habit.id)}
                    session={session}
                    step={Math.min(index, 4) + 2}
                  />
                ))}
              </ul>
            )}
          </section>
          <aside
            aria-labelledby="new-habit-heading"
            className="reveal lg:sticky lg:top-8"
            style={stagger(2)}
          >
            <Card>
              <CardHeader className="gap-2">
                <p className="eyebrow text-primary">Add to the ledger</p>
                <h2 id="new-habit-heading" className="font-display text-2xl leading-none">
                  New habit
                </h2>
              </CardHeader>
              <CardContent>
                <CreateHabitForm session={session} />
              </CardContent>
            </Card>
          </aside>
        </div>
      ) : null}
      {data?.habits.length ? (
        <HabitHistory habits={data.habits} today={data.today} session={session} />
      ) : null}
    </>
  );
}
