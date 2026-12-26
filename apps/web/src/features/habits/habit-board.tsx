import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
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
import { TagLabels } from "@/features/tags/tag-assignment";

/** The row of a habit that is still being logged: stamp, name, status and its entry control. */
function TodayRow({
  habit,
  date,
  entry,
  session,
}: {
  habit: HabitSummary;
  date: string;
  entry: SavedHabitEntry | undefined;
  session: VerifiedSession;
}) {
  return (
    <li>
      <div
        role="region"
        aria-label={habit.name}
        className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:gap-5"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <EntryStamp state={entryState(entry)} />
          <div className="min-w-0">
            <h3 className="text-base leading-snug font-semibold wrap-anywhere">{habit.name}</h3>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted-foreground">
              <span role="status">{entryStatusLabel(entry)}</span>
              {habit.type === "quantity" ? (
                <span className="border-l pl-2">Target {formatTarget(habit.target)}</span>
              ) : null}
            </p>
            <TagLabels session={session} tagIds={habit.tagIds} className="mt-1.5" />
          </div>
        </div>
        <HabitValueForm key={date} habit={habit} date={date} entry={entry} session={session} />
      </div>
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
      <div aria-hidden="true" className="grid gap-3">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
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
        <Alert role="alert" variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            Could not load habits.
            <Button variant="outline" size="sm" onClick={list.retry}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {data ? (
        <section aria-labelledby="today-heading" className="flex min-w-0 flex-col gap-5">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
            <div className="contents">
              <h2 id="today-heading">Today</h2>
              <p className="col-span-full row-start-2 text-sm flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
                <time dateTime={data.today}>{formatHabitDate(data.today)}</time>
                <span className="rounded-full bg-secondary px-2.5 py-1 text-foreground">
                  {data.timeZone}
                </span>
              </p>
            </div>
            <CreateHabitForm session={session} />
          </div>
          {active.length ? (
            <div>
              <div className="flex items-baseline justify-between gap-4">
                <p className="text-sm font-medium">
                  {complete} of {active.length} complete
                </p>
                <p className="text-sm text-muted-foreground">{percent}%</p>
              </div>
              <Progress
                value={percent}
                aria-label="Habits complete today"
                aria-valuetext={`${complete} of ${active.length} habits complete`}
                className="mt-2.5 gap-0"
                trackClassName="h-1.5 bg-secondary"
                indicatorClassName="bg-primary"
              />
            </div>
          ) : null}
          {active.length === 0 ? (
            <Empty className="rounded-2xl border border-dashed border-ink/25 bg-card py-12">
              <EmptyHeader>
                <EmptyMedia
                  variant="icon"
                  className="size-12 rounded-full bg-neel text-primary [&_svg:not([class*='size-'])]:size-5"
                >
                  <CircleCheckBig aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle className="text-xl">No active habits</EmptyTitle>
                <EmptyDescription>Create your first habit to open today’s ledger.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="ledger border-y">
              {active.map((habit) => (
                <TodayRow
                  key={habit.id}
                  habit={habit}
                  date={data.today}
                  entry={entries.get(habit.id)}
                  session={session}
                />
              ))}
            </ul>
          )}
        </section>
      ) : null}
      {data?.habits.length ? (
        <HabitHistory habits={data.habits} today={data.today} session={session} />
      ) : null}
    </>
  );
}
