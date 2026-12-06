import { habitDateSchema, habitTargetSchema, historyRangeSchema } from "@repo/schemas/habit";
import type { HabitSummary, HistoryRange, SavedHabitEntry } from "@repo/schemas/habit";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Separator } from "@repo/ui/components/separator";
import { Spinner } from "@repo/ui/components/spinner";
import { useId, useState } from "react";
import type { FormEvent } from "react";
import type { HabitSession } from "./habit-client";
import { HabitSaveError, habitSelectClass, HabitValueForm } from "./habit-forms";
import { habitHistoryKey, useHabitHistory, useHabitMutation } from "./use-habits";

const numberFormat = new Intl.NumberFormat();

function valueLabel(entry: SavedHabitEntry) {
  if (entry.type === "boolean") return entry.complete ? "Complete" : "Incomplete";
  return `${numberFormat.format(entry.value)} / ${numberFormat.format(entry.target)} · ${entry.complete ? "Complete" : "Incomplete"}`;
}

function HabitSettings({ habit, session }: { habit: HabitSummary; session: HabitSession }) {
  const id = useId();
  const mutation = useHabitMutation(session);
  const [target, setTarget] = useState<string>();
  const [invalid, setInvalid] = useState(false);
  const current =
    habit.type === "quantity" ? (habit.pendingTarget?.target ?? habit.target) : undefined;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = habitTargetSchema.safeParse(Number(target ?? current));
    setInvalid(!result.success);
    if (!result.success) return;
    mutation.mutate(
      { action: "change", id: habit.id, change: { action: "setTarget", target: result.data } },
      {
        onSuccess: () => setTarget(undefined),
      },
    );
  }

  if (habit.archivedDate) {
    return (
      <p className="text-sm text-muted-foreground">
        Archived <time dateTime={habit.archivedDate}>{habit.archivedDate}</time>
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {habit.type === "quantity" ? (
        <form noValidate className="flex flex-col gap-2" onSubmit={submit}>
          <FieldGroup className="flex-row items-end gap-2">
            <Field className="max-w-40" data-invalid={invalid}>
              <FieldLabel htmlFor={id}>New target</FieldLabel>
              <Input
                id={id}
                type="number"
                step="any"
                value={target ?? current ?? ""}
                onChange={(event) => {
                  setTarget(event.currentTarget.value);
                  setInvalid(false);
                }}
                aria-invalid={invalid}
                aria-describedby={invalid ? `${id}-error` : undefined}
                readOnly={mutation.isPending}
              />
            </Field>
            <Button variant="outline" type="submit" disabled={mutation.isPending}>
              Change target
            </Button>
          </FieldGroup>
          {invalid ? (
            <FieldError id={`${id}-error`}>Enter a target greater than zero.</FieldError>
          ) : null}
          {habit.pendingTarget ? (
            <p role="status" className="text-sm text-muted-foreground">
              Target {numberFormat.format(habit.pendingTarget.target)} starts{" "}
              <time dateTime={habit.pendingTarget.effectiveDate}>
                {habit.pendingTarget.effectiveDate}
              </time>
              .
            </p>
          ) : null}
        </form>
      ) : null}
      <Button
        variant="outline"
        className="self-start"
        disabled={mutation.isPending}
        onClick={() =>
          mutation.mutate({ action: "change", id: habit.id, change: { action: "archive" } })
        }
      >
        Archive habit
      </Button>
      <HabitSaveError error={mutation.error} />
    </div>
  );
}

function HistoryEntries({
  habit,
  range,
  session,
}: {
  habit: HabitSummary;
  range: HistoryRange;
  session: HabitSession;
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
            <Button variant="outline" size="sm" onClick={() => void history.refetch()}>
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
                    className="flex w-full justify-between"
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

function HabitHistoryDetail({
  habit,
  today,
  session,
}: {
  habit: HabitSummary;
  today: string;
  session: HabitSession;
}) {
  const id = useId();
  const client = useQueryClient();
  const lastDate = habit.archivedDate ?? today;
  const [from, setFrom] = useState(lastDate);
  const [to, setTo] = useState(lastDate);
  const [range, setRange] = useState<HistoryRange>();
  const [submitted, setSubmitted] = useState(false);
  const invalidFrom =
    submitted &&
    (!habitDateSchema.safeParse(from).success || from < habit.startDate || from > lastDate);
  const invalidTo =
    submitted && (!habitDateSchema.safeParse(to).success || to < from || to > lastDate);
  const loaded = range && from === range.from && to === range.to;

  function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    const result = historyRangeSchema.safeParse({ from, to });
    if (!result.success || from < habit.startDate || to > lastDate) return;
    if (loaded) {
      void client.invalidateQueries({ queryKey: habitHistoryKey(session, habit.id, result.data) });
    } else {
      setRange(result.data);
    }
  }

  return (
    <>
      <form noValidate className="flex flex-col gap-3" onSubmit={load}>
        <FieldGroup className="sm:grid sm:grid-cols-2">
          <Field data-invalid={invalidFrom}>
            <FieldLabel htmlFor={`${id}-from`}>From</FieldLabel>
            <Input
              id={`${id}-from`}
              type="date"
              min={habit.startDate}
              max={lastDate}
              value={from}
              onChange={(event) => {
                setFrom(event.currentTarget.value);
                setRange(undefined);
              }}
              aria-invalid={invalidFrom}
              aria-describedby={invalidFrom ? `${id}-from-error` : undefined}
            />
            {invalidFrom ? (
              <FieldError id={`${id}-from-error`}>
                Choose a date in this habit’s tracking period.
              </FieldError>
            ) : null}
          </Field>
          <Field data-invalid={invalidTo}>
            <FieldLabel htmlFor={`${id}-to`}>To</FieldLabel>
            <Input
              id={`${id}-to`}
              type="date"
              min={from || habit.startDate}
              max={lastDate}
              value={to}
              onChange={(event) => {
                setTo(event.currentTarget.value);
                setRange(undefined);
              }}
              aria-invalid={invalidTo}
              aria-describedby={invalidTo ? `${id}-to-error` : undefined}
            />
            {invalidTo ? (
              <FieldError id={`${id}-to-error`}>
                Choose an end date on or after the start and within the tracking period.
              </FieldError>
            ) : null}
          </Field>
        </FieldGroup>
        <Button variant="outline" type="submit" className="self-start">
          Load history
        </Button>
      </form>
      {loaded ? <HistoryEntries habit={habit} range={range} session={session} /> : null}
      <Separator />
      <HabitSettings habit={habit} session={session} />
    </>
  );
}

export function HabitHistory({
  habits,
  today,
  session,
}: {
  habits: HabitSummary[];
  today: string;
  session: HabitSession;
}) {
  const id = useId();
  const [habitId, setHabitId] = useState("");
  const habit = habits.find((item) => item.id === habitId) ?? habits[0];
  if (!habit) return null;
  return (
    <Card role="region" aria-label="Habit history">
      <CardHeader>
        <CardTitle>
          <h2>History</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor={id}>Habit</FieldLabel>
            <select
              id={id}
              className={habitSelectClass}
              value={habit.id}
              onChange={(event) => setHabitId(event.currentTarget.value)}
            >
              {habits.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                  {item.archivedDate ? " (archived)" : ""}
                </option>
              ))}
            </select>
          </Field>
        </FieldGroup>
        <HabitHistoryDetail key={habit.id} habit={habit} today={today} session={session} />
      </CardContent>
    </Card>
  );
}
