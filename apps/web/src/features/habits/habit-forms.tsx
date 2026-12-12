import { habitNameSchema, habitTargetSchema, quantityValueSchema } from "@repo/schemas/habit";
import type { CreateHabit, HabitSummary, SavedHabitEntry } from "@repo/schemas/habit";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Plus } from "lucide-react";
import { useId, useState } from "react";
import type { FormEvent } from "react";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { useHabitMutation } from "@/features/habits/habit-queries";

/** Shared select styling for compact habit controls. */
export const habitSelectClass =
  "h-8 w-full min-w-0 rounded-lg border border-input bg-background px-2.5 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive disabled:opacity-50";

/** Shows a recoverable save failure beside the form that caused it. */
export function HabitSaveError({ error }: { error: Error | null }) {
  if (!error) return null;
  return (
    <Alert role="alert" variant="destructive">
      <AlertDescription>{error.message}</AlertDescription>
    </Alert>
  );
}

/** Local draft and validation for one new habit. */
export function CreateHabitForm({ session }: { session: VerifiedSession }) {
  const id = useId();
  const mutation = useHabitMutation(session);
  const [name, setName] = useState("");
  const [type, setType] = useState<"boolean" | "quantity">("boolean");
  const [target, setTarget] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const validName = habitNameSchema.safeParse(name);
  const validTarget = habitTargetSchema.safeParse(Number(target));
  const nameError = submitted && !validName.success;
  const targetError = submitted && type === "quantity" && !validTarget.success;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (!validName.success || (type === "quantity" && !validTarget.success)) return;
    const habit: CreateHabit =
      type === "quantity" && validTarget.success
        ? { name: validName.data, type, target: validTarget.data }
        : { name: validName.data, type: "boolean" };
    mutation.mutate(
      { action: "create", habit },
      {
        onSuccess: () => {
          setName("");
          setTarget("");
          setType("boolean");
          setSubmitted(false);
        },
      },
    );
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <FieldGroup>
        <Field data-invalid={nameError}>
          <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
          <Input
            id={`${id}-name`}
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
            readOnly={mutation.isPending}
            aria-invalid={nameError}
            aria-describedby={nameError ? `${id}-name-error` : undefined}
          />
          {nameError ? <FieldError id={`${id}-name-error`}>Enter a habit name.</FieldError> : null}
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-type`}>Type</FieldLabel>
          <select
            id={`${id}-type`}
            className={habitSelectClass}
            value={type}
            disabled={mutation.isPending}
            onChange={(event) =>
              setType(event.currentTarget.value === "quantity" ? "quantity" : "boolean")
            }
          >
            <option value="boolean">Yes or no</option>
            <option value="quantity">Quantity</option>
          </select>
        </Field>
        {type === "quantity" ? (
          <Field data-invalid={targetError}>
            <FieldLabel htmlFor={`${id}-target`}>Daily target</FieldLabel>
            <Input
              id={`${id}-target`}
              type="number"
              step="any"
              value={target}
              onChange={(event) => setTarget(event.currentTarget.value)}
              readOnly={mutation.isPending}
              aria-invalid={targetError}
              aria-describedby={targetError ? `${id}-target-error` : undefined}
            />
            {targetError ? (
              <FieldError id={`${id}-target-error`}>Enter a target greater than zero.</FieldError>
            ) : null}
          </Field>
        ) : null}
      </FieldGroup>
      <HabitSaveError error={mutation.error} />
      <Button type="submit" className="self-start" disabled={mutation.isPending}>
        <Plus data-icon="inline-start" aria-hidden="true" /> Add habit
      </Button>
    </form>
  );
}

/** Saves a boolean or quantity value for one habit and date. */
export function HabitValueForm({
  habit,
  date,
  entry,
  session,
  allowClear = false,
}: {
  habit: HabitSummary;
  date: string;
  entry: SavedHabitEntry | undefined;
  session: VerifiedSession;
  allowClear?: boolean;
}) {
  const id = useId();
  const mutation = useHabitMutation(session);
  const [draft, setDraft] = useState<string>();
  const [invalid, setInvalid] = useState(false);
  const value = draft ?? (entry ? String(entry.value) : "");
  const label = habit.type === "boolean" ? `Status for ${habit.name}` : `Value for ${habit.name}`;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = quantityValueSchema.safeParse(value === "" ? NaN : Number(value));
    const entryValue =
      habit.type === "boolean"
        ? value === ""
          ? undefined
          : value === "true"
        : parsed.success
          ? parsed.data
          : undefined;
    setInvalid(entryValue === undefined);
    if (entryValue === undefined) return;
    mutation.mutate(
      { action: "save", id: habit.id, date, entry: { value: entryValue } },
      {
        onSuccess: () => setDraft(undefined),
      },
    );
  }

  function changeValue(next: string) {
    setDraft(next);
    setInvalid(false);
  }

  const inputProps = {
    "aria-label": label,
    id,
    value,
    "aria-invalid": invalid,
    "aria-describedby": invalid ? `${id}-error` : undefined,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      changeValue(event.currentTarget.value),
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-2">
      <FieldGroup className="flex-row flex-wrap items-start gap-2">
        <Field className="min-w-36 flex-1" data-invalid={invalid}>
          {habit.type === "boolean" ? (
            <select {...inputProps} className={habitSelectClass} disabled={mutation.isPending}>
              <option value="" disabled>
                Choose status
              </option>
              <option value="true">Done</option>
              <option value="false">Incomplete</option>
            </select>
          ) : (
            <Input
              {...inputProps}
              type="number"
              min="0"
              step="any"
              placeholder="Enter value"
              readOnly={mutation.isPending}
            />
          )}
          {invalid ? (
            <FieldError id={`${id}-error`}>
              {habit.type === "boolean" ? "Choose a status." : "Enter a value of zero or more."}
            </FieldError>
          ) : null}
        </Field>
        <Button variant="outline" type="submit" disabled={mutation.isPending}>
          Save
        </Button>
        {allowClear && entry ? (
          <Button
            variant="ghost"
            type="button"
            disabled={mutation.isPending}
            onClick={() => {
              mutation.mutate(
                { action: "clear", id: habit.id, date },
                {
                  onSuccess: () => {
                    setDraft(undefined);
                    setInvalid(false);
                  },
                },
              );
            }}
          >
            Clear entry
          </Button>
        ) : null}
      </FieldGroup>
      <HabitSaveError error={mutation.error} />
    </form>
  );
}
