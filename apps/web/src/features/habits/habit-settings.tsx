import { habitTargetSchema } from "@repo/schemas/habit";
import { Button } from "@repo/ui/components/button";
import { Field, FieldError, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Archive } from "lucide-react";
import { useId, useState } from "react";
import type { FormEvent } from "react";
import type { VerifiedSession } from "@/features/auth/auth.types";
import type { HabitSummary } from "@repo/schemas/habit";
import { formatHabitDate, formatTarget } from "@/features/habits/habit-display";
import { HabitSaveError } from "@/features/habits/habit-forms";
import { useHabitMutation } from "@/features/habits/habit-queries";

/** Target changes and archiving for one habit; drafts stay local to this form. */
export function HabitSettings({
  habit,
  session,
}: {
  habit: HabitSummary;
  session: VerifiedSession;
}) {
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
      { onSuccess: () => setTarget(undefined) },
    );
  }

  if (habit.archivedDate) {
    return (
      <p className="text-sm text-muted-foreground">
        Archived <time dateTime={habit.archivedDate}>{formatHabitDate(habit.archivedDate)}</time>.
        Its history stays selectable above.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <div
        className={`flex flex-wrap items-start gap-x-12 gap-y-5 ${habit.type === "quantity" ? "justify-between" : ""}`}
      >
        {habit.type === "quantity" ? (
          <form noValidate className="flex flex-col gap-3" onSubmit={submit}>
            <div className="flex flex-wrap items-center gap-2">
              <Field className="w-32" data-invalid={invalid}>
                <FieldLabel htmlFor={id}>New target</FieldLabel>
                <Input
                  id={id}
                  type="number"
                  inputMode="decimal"
                  step="any"
                  className="font-mono tabular-nums"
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
              <Button
                variant="outline"
                type="submit"
                className="mt-6"
                disabled={mutation.isPending}
              >
                Change target
              </Button>
            </div>
            {invalid ? (
              <FieldError id={`${id}-error`}>Enter a target greater than zero.</FieldError>
            ) : null}
            {habit.pendingTarget ? (
              <p role="status" className="text-sm text-muted-foreground">
                Target {formatTarget(habit.pendingTarget.target)} starts{" "}
                <time dateTime={habit.pendingTarget.effectiveDate}>
                  {habit.pendingTarget.effectiveDate}
                </time>
                .
              </p>
            ) : null}
          </form>
        ) : null}
        <div className="flex flex-col gap-2">
          <p className="eyebrow text-muted-foreground">Retire</p>
          <Button
            variant="outline"
            disabled={mutation.isPending}
            onClick={() =>
              mutation.mutate({ action: "change", id: habit.id, change: { action: "archive" } })
            }
          >
            <Archive data-icon="inline-start" aria-hidden="true" />
            Archive habit
          </Button>
        </div>
      </div>
      <HabitSaveError error={mutation.error} />
    </div>
  );
}
