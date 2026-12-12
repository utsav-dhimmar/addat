import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { Empty, EmptyHeader, EmptyTitle } from "@repo/ui/components/empty";
import { Spinner } from "@repo/ui/components/spinner";
import { Check, CircleDashed } from "lucide-react";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { formatHabitDate, formatTarget, entryStatusLabel } from "@/features/habits/habit-display";
import { CreateHabitForm, HabitValueForm } from "@/features/habits/habit-forms";
import { HabitHistory } from "@/features/habits/habit-history";
import { useHabits } from "@/features/habits/habit-queries";

/** Today's habits, creation and history beneath one verified session. */
export function HabitBoard({ session }: { session: VerifiedSession }) {
  const list = useHabits(session);
  const data = list.data;
  const entries = new Map(data?.todayEntries.map((entry) => [entry.habitId, entry]));
  const active = data?.habits.filter((habit) => habit.archivedDate === null) ?? [];
  return (
    <>
      {list.isPending ? (
        <p role="status" className="flex items-center gap-2">
          <Spinner /> Loading habits…
        </p>
      ) : null}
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
        <>
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <section aria-labelledby="today-heading" className="flex flex-col gap-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <h2 id="today-heading" className="text-xl font-semibold">
                  Today
                </h2>
                <p className="text-sm text-muted-foreground">
                  <time dateTime={data.today}>{formatHabitDate(data.today)}</time>
                  <span className="ml-2">{data.timeZone}</span>
                </p>
              </div>
              {active.length === 0 ? (
                <Empty className="border">
                  <EmptyHeader>
                    <EmptyTitle>No active habits</EmptyTitle>
                  </EmptyHeader>
                </Empty>
              ) : (
                <ul className="flex flex-col gap-3">
                  {active.map((habit) => {
                    const entry = entries.get(habit.id);
                    return (
                      <li key={habit.id}>
                        <Card
                          role="region"
                          aria-label={habit.name}
                          className="sm:grid sm:grid-cols-2 sm:items-start lg:flex xl:grid"
                        >
                          <CardHeader>
                            <CardTitle>
                              <h3 className="wrap-anywhere">{habit.name}</h3>
                            </CardTitle>
                            <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
                              {entry?.complete ? (
                                <Check aria-hidden="true" className="size-4" />
                              ) : (
                                <CircleDashed aria-hidden="true" className="size-4" />
                              )}
                              <span role="status">{entryStatusLabel(entry)}</span>
                              {habit.type === "quantity" ? (
                                <span>· Target {formatTarget(habit.target)}</span>
                              ) : null}
                            </p>
                          </CardHeader>
                          <CardContent>
                            <HabitValueForm
                              key={data.today}
                              habit={habit}
                              date={data.today}
                              entry={entry}
                              session={session}
                            />
                          </CardContent>
                        </Card>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>New habit</h2>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CreateHabitForm session={session} />
              </CardContent>
            </Card>
          </div>
          {data.habits.length ? (
            <HabitHistory habits={data.habits} today={data.today} session={session} />
          ) : null}
        </>
      ) : null}
    </>
  );
}
