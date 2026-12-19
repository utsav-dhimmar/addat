import { habitDateSchema, historyRangeSchema } from "@repo/schemas/habit";
import type { HabitSummary, HistoryRange } from "@repo/schemas/habit";
import { Button } from "@repo/ui/components/button";
import { Field, FieldError, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { useId, useState } from "react";
import type { FormEvent } from "react";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { useRefreshHabitHistory } from "@/features/habits/habit-queries";

/** Selects an inclusive date range and owns its validation and same-range refresh. */
export function HistoryRangeSelection({
  habit,
  today,
  session,
  current,
  onLoad,
  onClear,
}: {
  habit: HabitSummary;
  today: string;
  session: VerifiedSession;
  current: HistoryRange | undefined;
  onLoad: (range: HistoryRange) => void;
  onClear: () => void;
}) {
  const id = useId();
  const refreshHistory = useRefreshHabitHistory(session);
  const lastDate = habit.archivedDate ?? today;
  const [from, setFrom] = useState(lastDate);
  const [to, setTo] = useState(lastDate);
  const [submitted, setSubmitted] = useState(false);
  const invalidFrom =
    submitted &&
    (!habitDateSchema.safeParse(from).success || from < habit.startDate || from > lastDate);
  const invalidTo =
    submitted && (!habitDateSchema.safeParse(to).success || to < from || to > lastDate);
  const loaded = current && from === current.from && to === current.to;

  function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    const result = historyRangeSchema.safeParse({ from, to });
    if (!result.success || from < habit.startDate || to > lastDate) return;
    if (loaded) void refreshHistory(habit.id, result.data);
    else onLoad(result.data);
  }

  return (
    <form
      noValidate
      className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
      onSubmit={load}
    >
      <Field className="min-w-0" data-invalid={invalidFrom}>
        <FieldLabel htmlFor={`${id}-from`}>From</FieldLabel>
        <Input
          id={`${id}-from`}
          type="date"
          min={habit.startDate}
          max={lastDate}
          value={from}
          onChange={(event) => {
            setFrom(event.currentTarget.value);
            onClear();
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
      <Field className="min-w-0" data-invalid={invalidTo}>
        <FieldLabel htmlFor={`${id}-to`}>To</FieldLabel>
        <Input
          id={`${id}-to`}
          type="date"
          min={from || habit.startDate}
          max={lastDate}
          value={to}
          onChange={(event) => {
            setTo(event.currentTarget.value);
            onClear();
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
      {/* Sits level with the date inputs, below their captions. */}
      <Button variant="outline" type="submit" className="sm:mt-7">
        Load history
      </Button>
    </form>
  );
}
