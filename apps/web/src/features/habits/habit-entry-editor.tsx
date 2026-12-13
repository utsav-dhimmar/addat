import { habitDateSchema } from "@repo/schemas/habit";
import type { HabitSummary, HistoryRange } from "@repo/schemas/habit";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Spinner } from "@repo/ui/components/spinner";
import { useId, useState } from "react";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { formatHabitDay, valueLabel } from "@/features/habits/habit-display";
import { HabitValueForm } from "@/features/habits/habit-forms";
import { useHabitHistory } from "@/features/habits/habit-queries";

/** Loads one habit's range and edits a single saved entry in place. */
export function HistoryEntries({
  habit,
  range,
  session,
}: {
  habit: HabitSummary;
  range: HistoryRange;
  session: VerifiedSession;
}) {
  const id = useId();
  const history = useHabitHistory(session, habit.id, range);
  const [date, setDate] = useState(range.to);
  const validDate =
    habitDateSchema.safeParse(date).success && date >= range.from && date <= range.to;
  const entry = history.data?.find((saved) => saved.date === date);

  return (
    <div className="flex flex-col gap-5">
      {history.isPending ? (
        <>
          <p role="status" className="flex items-center gap-2 text-muted-foreground">
            <Spinner aria-hidden="true" /> Loading history…
          </p>
          <Skeleton aria-hidden="true" className="h-40 rounded-xl" />
        </>
      ) : null}
      {history.isError ? (
        <Alert role="alert" variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            Could not load history.
            <Button variant="outline" size="sm" onClick={history.retry}>
              Retry history
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {history.data ? (
        <div className="grid gap-6 md:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]">
          <div className="min-w-0">
            <p className="eyebrow text-muted-foreground">Saved entries</p>
            {history.data.length ? (
              <ul className="ledger mt-3 max-h-80 overflow-y-auto rounded-xl bg-card ring-1 ring-foreground/10">
                {history.data.map((saved) => (
                  <li key={saved.date}>
                    <Button
                      variant="ghost"
                      aria-current={saved.date === date ? "true" : undefined}
                      className="h-auto w-full flex-wrap justify-between gap-x-3 gap-y-1 rounded-none px-4 py-3 font-normal hover:bg-secondary aria-[current=true]:bg-neel aria-[current=true]:text-foreground"
                      onClick={() => setDate(saved.date)}
                    >
                      <time dateTime={saved.date} className="font-mono text-xs">
                        {formatHabitDay(saved.date)}
                      </time>
                      {/* Keeps a space between date and value in the spoken name. */}{" "}
                      <span className="font-mono text-xs text-muted-foreground">
                        {valueLabel(saved)}
                      </span>
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-border px-4 py-5 text-sm text-muted-foreground">
                No entries in this range.
              </p>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <FieldGroup>
              <Field data-invalid={!validDate}>
                <FieldLabel htmlFor={id}>Entry date</FieldLabel>
                <Input
                  id={id}
                  type="date"
                  min={range.from}
                  max={range.to}
                  className="sm:max-w-56"
                  value={date}
                  onChange={(event) => setDate(event.currentTarget.value)}
                  aria-invalid={!validDate}
                  aria-describedby={validDate ? undefined : `${id}-error`}
                />
                {!validDate ? (
                  <FieldError id={`${id}-error`}>Choose a date in the loaded range.</FieldError>
                ) : null}
              </Field>
            </FieldGroup>
            {validDate ? (
              <div
                role="group"
                aria-label={`Entry for ${date}`}
                className="rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:p-5"
              >
                <p className="eyebrow text-muted-foreground">Saved value</p>
                <p role="status" className="mt-1.5 font-mono text-sm">
                  {entry ? valueLabel(entry) : "No entry"}
                </p>
                <div className="mt-4 border-t border-border pt-4">
                  <HabitValueForm
                    key={date}
                    habit={habit}
                    session={session}
                    date={date}
                    entry={entry}
                    allowClear
                  />
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
