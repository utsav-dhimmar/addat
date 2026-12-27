import { EditorDialog, supportsModalDialog } from "@repo/ui/components/editor-dialog";
import { habitNameSchema, habitTargetSchema, quantityValueSchema } from "@repo/schemas/habit";
import type { CreateHabit, HabitSummary, SavedHabitEntry } from "@repo/schemas/habit";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { Spinner } from "@repo/ui/components/spinner";
import { Plus } from "lucide-react";
import { useId, useState } from "react";
import type { FormEvent } from "react";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { booleanState, formatTarget } from "@/features/habits/habit-display";
import { EntryStamp } from "@/features/habits/habit-stamp";
import { useHabitMutation } from "@/features/habits/habit-queries";
import { isTagAssignmentError } from "@/features/tags/tag-assignment";
import { TagPicker } from "@/features/tags/tag-picker";
import { useRefreshTags } from "@/features/tags/tag-queries";

const habitTypeLabels = { boolean: "Yes or no", quantity: "Quantity" };
const habitStatusLabels = { true: "Done", false: "Incomplete" };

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
  const refreshTags = useRefreshTags(session);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<"boolean" | "quantity">("boolean");
  const [target, setTarget] = useState("");
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const validName = habitNameSchema.safeParse(name);
  const validTarget = habitTargetSchema.safeParse(Number(target));
  const nameError = submitted && !validName.success;
  const targetError = submitted && type === "quantity" && !validTarget.success;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (!validName.success || (type === "quantity" && !validTarget.success)) {
      document.getElementById(id + (validName.success ? "-target" : "-name"))?.focus();
      return;
    }
    // An untagged habit omits the field; any selection replaces it as a whole.
    const assignment = tagIds.length ? { tagIds } : {};
    const habit: CreateHabit =
      type === "quantity" && validTarget.success
        ? { name: validName.data, type, target: validTarget.data, ...assignment }
        : { name: validName.data, type: "boolean", ...assignment };
    mutation.mutate(
      { action: "create", habit },
      {
        onSuccess: () => {
          setName("");
          setTarget("");
          setType("boolean");
          setTagIds([]);
          setSubmitted(false);
          setOpen(false);
        },
        // The lost tag is reviewed against a refreshed catalog. Every other field of the draft stays.
        onError: async (error) => {
          if (isTagAssignmentError(error)) await refreshTags();
        },
      },
    );
  }

  function cancel() {
    setOpen(false);
    setName("");
    setTarget("");
    setType("boolean");
    setTagIds([]);
    setSubmitted(false);
    mutation.reset();
  }
  return (
    <>
      {supportsModalDialog() && (
        <Button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <Plus aria-hidden="true" /> New habit
        </Button>
      )}
      {(open || !supportsModalDialog()) && (
        <EditorDialog
          title="New habit"
          titleId="new-habit-heading"
          busy={mutation.isPending}
          dismiss={cancel}
        >
          <form noValidate onSubmit={submit} className="flex flex-col gap-5">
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
                {nameError ? (
                  <FieldError id={`${id}-name-error`}>Enter a habit name.</FieldError>
                ) : null}
              </Field>
              <div className="grid gap-4 sm:has-[input[type=number]]:grid-cols-2">
                <Field data-disabled={mutation.isPending}>
                  <FieldLabel htmlFor={`${id}-type`}>Type</FieldLabel>
                  <Select
                    items={habitTypeLabels}
                    value={type}
                    disabled={mutation.isPending}
                    onValueChange={(next) => {
                      if (next !== null) setType(next);
                    }}
                  >
                    <SelectTrigger id={`${id}-type`} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="boolean">{habitTypeLabels.boolean}</SelectItem>
                        <SelectItem value="quantity">{habitTypeLabels.quantity}</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
                {type === "quantity" ? (
                  <Field data-invalid={targetError}>
                    <FieldLabel htmlFor={`${id}-target`}>Daily target</FieldLabel>
                    <Input
                      id={`${id}-target`}
                      type="number"
                      inputMode="decimal"
                      step="any"
                      className="tabular-nums"
                      value={target}
                      onChange={(event) => setTarget(event.currentTarget.value)}
                      readOnly={mutation.isPending}
                      aria-invalid={targetError}
                      aria-describedby={targetError ? `${id}-target-error` : undefined}
                    />
                    {targetError ? (
                      <FieldError id={`${id}-target-error`}>
                        Enter a target greater than zero.
                      </FieldError>
                    ) : null}
                  </Field>
                ) : null}
              </div>
              <TagPicker
                session={session}
                value={tagIds}
                onChange={setTagIds}
                disabled={mutation.isPending}
              />
            </FieldGroup>
            <HabitSaveError error={mutation.error} />
            <div className="flex flex-wrap justify-end gap-2">
              {open && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={mutation.isPending}
                  onClick={cancel}
                >
                  Cancel
                </Button>
              )}
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? (
                  <Spinner data-icon="inline-start" aria-hidden="true" />
                ) : (
                  <Plus data-icon="inline-start" aria-hidden="true" />
                )}
                Add habit
              </Button>
            </div>
          </form>
        </EditorDialog>
      )}
    </>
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
  const saved = entry ? String(entry.value) : "";
  const value = draft ?? saved;
  // Save only turns into a filled key once the shown value differs from the stored one.
  const dirty = draft !== undefined && draft !== saved;
  const label = habit.type === "boolean" ? `Status for ${habit.name}` : `Value for ${habit.name}`;
  const target =
    entry?.type === "quantity"
      ? entry.target
      : habit.type === "quantity"
        ? habit.target
        : undefined;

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

  const controlProps = {
    "aria-label": label,
    id,
    "aria-invalid": invalid,
    "aria-describedby": invalid ? `${id}-error` : undefined,
  };

  return (
    // Full width on its own row; beside the habit name it shrinks to its controls.
    <form
      noValidate
      onSubmit={submit}
      className="flex w-full flex-col gap-2 sm:w-auto sm:max-w-full sm:flex-initial"
    >
      <div className="flex flex-wrap items-center gap-2">
        {habit.type === "boolean" ? (
          <Field
            className="min-w-44 flex-1 sm:w-48 sm:flex-initial"
            data-invalid={invalid}
            data-disabled={mutation.isPending}
          >
            <Select
              items={habitStatusLabels}
              value={value || null}
              disabled={mutation.isPending}
              onValueChange={(next) => {
                if (next !== null) changeValue(next);
              }}
            >
              <SelectTrigger {...controlProps} className="w-full">
                <EntryStamp state={booleanState(value)} className="size-5" />
                <SelectValue placeholder="Choose status" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="true">{habitStatusLabels.true}</SelectItem>
                  <SelectItem value="false">{habitStatusLabels.false}</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        ) : (
          <>
            <Field className="min-w-28 flex-1 sm:w-36 sm:flex-initial" data-invalid={invalid}>
              <Input
                {...controlProps}
                value={value}
                onChange={(event) => changeValue(event.currentTarget.value)}
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder="Enter value"
                className="tabular-nums"
                readOnly={mutation.isPending}
              />
            </Field>
            {target === undefined ? null : (
              <span aria-hidden="true" className="text-xs text-muted-foreground">
                / {formatTarget(target)}
              </span>
            )}
          </>
        )}
        <Button type="submit" variant={dirty ? "default" : "outline"} disabled={mutation.isPending}>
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
      </div>
      {invalid ? (
        <FieldError id={`${id}-error`}>
          {habit.type === "boolean" ? "Choose a status." : "Enter a value of zero or more."}
        </FieldError>
      ) : null}
      <HabitSaveError error={mutation.error} />
    </form>
  );
}
