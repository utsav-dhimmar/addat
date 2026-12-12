import { habitDateSchema } from "@repo/schemas/habit";
import type { HabitSummary, HistoryRange } from "@repo/schemas/habit";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Spinner } from "@repo/ui/components/spinner";
import { useId, useState } from "react";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { valueLabel } from "@/features/habits/habit-display";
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
    <div className="flex flex-col gap-3">
      {history.isPending ? (
        <p role="status" className="flex items-center gap-2">
          <Spinner /> Loading history…
        </p>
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
        <>
          {history.data.length ? (
            <ul className="divide-y divide-border">
              {history.data.map((saved) => (
                <li key={saved.date}>
                  <Button
                    variant="ghost"
                    className="flex h-auto w-full flex-wrap justify-between whitespace-normal"
                    onClick={() => setDate(saved.date)}
                  >
                    <time dateTime={saved.date}>{saved.date}</time>
                    <span className="text-muted-foreground">{valueLabel(saved)}</span>
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No entries in this range.</p>
          )}
          <FieldGroup>
            <Field data-invalid={!validDate}>
              <FieldLabel htmlFor={id}>Entry date</FieldLabel>
              <Input
                id={id}
                type="date"
                min={range.from}
                max={range.to}
                className="max-w-56"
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
            <div role="group" aria-label={`Entry for ${date}`} className="flex flex-col gap-2">
              <p role="status" className="text-sm text-muted-foreground">
                {entry ? valueLabel(entry) : "No entry"}
              </p>
              <HabitValueForm
                key={date}
                habit={habit}
                session={session}
                date={date}
                entry={entry}
                allowClear
              />
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
