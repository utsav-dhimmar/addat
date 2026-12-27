import { habitTargetSchema } from "@repo/schemas/habit";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Field, FieldError, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { Archive } from "lucide-react";
import { useId, useState } from "react";
import type { FormEvent } from "react";
import type { VerifiedSession } from "@/features/auth/auth.types";
import type { HabitSummary } from "@repo/schemas/habit";
import { formatHabitDate, formatTarget } from "@/features/habits/habit-display";
import { HabitRequestError } from "@/features/habits/habit-client";
import { HabitSaveError } from "@/features/habits/habit-forms";
import { useHabitMutation } from "@/features/habits/habit-queries";
import { isTagAssignmentError, TagLabels } from "@/features/tags/tag-assignment";
import { TagPicker } from "@/features/tags/tag-picker";
import { useRefreshTags } from "@/features/tags/tag-queries";

/** Target changes, archiving and tags for one habit; drafts stay local to this form. */
export function HabitSettings({
  habit,
  session,
}: {
  habit: HabitSummary;
  session: VerifiedSession;
}) {
  const id = useId();
  const targets = useHabitMutation(session);
  const tags = useHabitMutation(session);
  const refreshTags = useRefreshTags(session);
  const busy = targets.isPending || tags.isPending;
  const [target, setTarget] = useState<string>();
  const [invalid, setInvalid] = useState(false);
  // A tag draft exists only once the owner changes the selection. Until then the confirmed tags show.
  const [draft, setDraft] = useState<string[]>();
  // The revision a rejected draft was sent with, so a retry waits for a refreshed one.
  const [sentAt, setSentAt] = useState<number>();
  const current =
    habit.type === "quantity" ? (habit.pendingTarget?.target ?? habit.target) : undefined;
  const conflict = tags.error instanceof HabitRequestError && tags.error.status === 409;
  const unavailable = isTagAssignmentError(tags.error);
  const reviewed = conflict && sentAt !== habit.tagRevision;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = habitTargetSchema.safeParse(Number(target ?? current));
    setInvalid(!result.success);
    if (!result.success) return;
    targets.mutate(
      { action: "change", id: habit.id, change: { action: "setTarget", target: result.data } },
      { onSuccess: () => setTarget(undefined) },
    );
  }

  /** Replaces the whole set at one tag revision. A stale revision is kept for review, not retried. */
  function saveTags(tagRevision: number) {
    if (!draft) return;
    setSentAt(tagRevision);
    tags.mutate(
      {
        action: "change",
        id: habit.id,
        change: { action: "setTags", tagIds: draft, tagRevision },
      },
      {
        onSuccess: () => setDraft(undefined),
        onError: async (error) => {
          // The lost tag is reviewed against a refreshed catalog. The draft and its other tags stay.
          if (isTagAssignmentError(error)) await refreshTags();
        },
      },
    );
  }

  function cancelTags() {
    setDraft(undefined);
    tags.reset();
  }

  const tagEditor = (
    <div className="flex min-w-0 flex-col gap-3">
      <TagPicker
        session={session}
        value={draft ?? habit.tagIds}
        onChange={setDraft}
        disabled={busy}
      />
      {tags.error && !conflict ? (
        unavailable ? (
          <Alert role="alert" variant="destructive">
            <AlertDescription>
              {tags.error.message} Your other selections are kept.
            </AlertDescription>
          </Alert>
        ) : (
          <HabitSaveError error={tags.error} />
        )
      ) : null}
      {conflict ? (
        <Alert role="alert">
          <AlertDescription className="flex min-w-0 flex-col gap-2">
            <span>Another save changed this habit’s tags. The latest saved tags:</span>
            <TagLabels session={session} tagIds={habit.tagIds} />
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-fit"
              disabled={busy || !reviewed}
              onClick={() => saveTags(habit.tagRevision)}
            >
              Keep my draft
            </Button>
            {reviewed ? null : (
              <span className="text-muted-foreground">Loading the latest tags…</span>
            )}
          </AlertDescription>
        </Alert>
      ) : null}
      {draft ? (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            type="button"
            disabled={busy || conflict}
            onClick={() => saveTags(habit.tagRevision)}
          >
            Save tags
          </Button>
          <Button size="sm" type="button" variant="outline" disabled={busy} onClick={cancelTags}>
            Cancel
          </Button>
        </div>
      ) : null}
    </div>
  );

  // An archived habit keeps its tags editable, but not its target or its place on Today.
  if (habit.archivedDate) {
    return (
      <div className="flex min-w-0 flex-col gap-5">
        <p className="text-sm text-muted-foreground">
          Archived <time dateTime={habit.archivedDate}>{formatHabitDate(habit.archivedDate)}</time>.
          Its history stays selectable above and its tags stay editable.
        </p>
        {tagEditor}
      </div>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div
        className={`flex flex-wrap items-start gap-x-6 gap-y-4 ${habit.type === "quantity" ? "justify-between" : ""}`}
      >
        {habit.type === "quantity" ? (
          <form noValidate className="flex flex-col gap-3" onSubmit={submit}>
            <div className="flex flex-wrap items-end gap-2">
              <Field className="min-w-24 flex-1" data-invalid={invalid}>
                <FieldLabel htmlFor={id}>New target</FieldLabel>
                <Input
                  id={id}
                  type="number"
                  inputMode="decimal"
                  step="any"
                  className="tabular-nums"
                  value={target ?? current ?? ""}
                  onChange={(event) => {
                    setTarget(event.currentTarget.value);
                    setInvalid(false);
                  }}
                  aria-invalid={invalid}
                  aria-describedby={invalid ? `${id}-error` : undefined}
                  readOnly={busy}
                />
              </Field>
              <Button variant="outline" type="submit" disabled={busy}>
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
          <p className="text-sm text-muted-foreground">Retire</p>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              targets.mutate({ action: "change", id: habit.id, change: { action: "archive" } })
            }
          >
            <Archive data-icon="inline-start" aria-hidden="true" />
            Archive habit
          </Button>
        </div>
      </div>
      {tagEditor}
      <HabitSaveError error={targets.error} />
    </div>
  );
}
