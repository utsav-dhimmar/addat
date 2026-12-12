import { habitTargetSchema } from "@repo/schemas/habit";
import { Button } from "@repo/ui/components/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { useId, useState } from "react";
import type { FormEvent } from "react";
import type { VerifiedSession } from "@/features/auth/auth.types";
import type { HabitSummary } from "@repo/schemas/habit";
import { formatTarget } from "@/features/habits/habit-display";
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
        Archived <time dateTime={habit.archivedDate}>{habit.archivedDate}</time>
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {habit.type === "quantity" ? (
        <form noValidate className="flex flex-col gap-2" onSubmit={submit}>
          <FieldGroup className="flex-row flex-wrap items-end gap-2">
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
              Target {formatTarget(habit.pendingTarget.target)} starts{" "}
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
