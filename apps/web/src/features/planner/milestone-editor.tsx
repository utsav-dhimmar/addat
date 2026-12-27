import { useState } from "react";
import { EditorDialog } from "@repo/ui/components/editor-dialog";
import { Button } from "@repo/ui/components/button";
import type { Milestone, MilestoneYear } from "@repo/schemas/milestone";
import { saveMilestoneSchema, yearSchema } from "@repo/schemas/milestone";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { isTagAssignmentError, TagLabels } from "@/features/tags/tag-assignment";
import { TagPicker } from "@/features/tags/tag-picker";
import { isConflict } from "@/features/planner/milestone-queries";

export type Draft = {
  action: "edit" | "move" | "toggle" | "delete";
  item: Milestone;
  originalDate: string | null;
  /** The selection once the owner changes it. Until then the confirmed tags are kept. */
  tagIds?: string[];
};
type Props = {
  draft: Draft;
  plan: MilestoneYear;
  session: VerifiedSession;
  busy: boolean;
  error: Error | null;
  refreshFailed: boolean;
  update: (next: Draft) => void;
  save: () => void;
  cancel: () => void;
  retry: () => void;
};

export function MilestoneEditor({
  draft,
  plan,
  session,
  busy,
  error,
  refreshFailed,
  update,
  save,
  cancel,
  retry,
}: Props) {
  const [checked, setChecked] = useState(false);
  const [cleared, setCleared] = useState(false);
  const [badDate, setBadDate] = useState(false);
  const { item, action, originalDate, tagIds } = draft;
  const moving = action === "move";
  const quick = action === "delete" || action === "toggle";
  const title = moving
    ? "Move milestone"
    : action === "toggle"
      ? "Update completion"
      : action === "delete"
        ? "Delete milestone"
        : item.revision
          ? "Edit milestone"
          : "New milestone";
  const stale = isConflict(error);
  const current = plan.milestones.find((row) => row.id === item.id);
  const validYear = yearSchema.safeParse(item.year).success;
  const result = saveMilestoneSchema.safeParse({
    title: item.title,
    notes: item.notes,
    year: item.year,
    targetDate: item.targetDate,
    revision: item.revision,
    done: item.done,
    tagIds: tagIds ?? item.tagIds,
  });
  const problem = badDate
    ? "Enter a complete, valid target date."
    : moving && (!validYear || item.year === plan.year)
      ? "Choose a different four-digit year from 0100 to 9999."
      : moving &&
          originalDate &&
          !cleared &&
          (!item.targetDate || !item.targetDate.startsWith(item.year + "-"))
        ? "Choose a new target date or clear the original date."
        : !item.title.trim()
          ? "Enter a title."
          : !result.success
            ? "Check the title, notes and target date for this year."
            : "";
  function edit(fields: Partial<Milestone>) {
    update({ ...draft, item: { ...item, ...fields } });
  }
  function editTags(selection: string[]) {
    update({ ...draft, tagIds: selection });
  }
  return (
    <EditorDialog title={title} titleId="milestone-editor" busy={busy} dismiss={cancel}>
      <form
        noValidate
        className="grid min-w-0 gap-4 wrap-anywhere"
        onSubmit={(event) => {
          event.preventDefault();
          setChecked(true);
          if (!problem && !busy && !stale) save();
        }}
      >
        <fieldset disabled={busy} className="grid min-w-0 gap-4 text-sm font-semibold">
          {moving || quick ? (
            <p>
              {item.title} · {plan.year}
              {action === "toggle" && (item.done ? " · Mark done" : " · Reopen")}
            </p>
          ) : (
            <>
              <label>
                Title
                <input
                  className="planner-input mt-2"
                  value={item.title}
                  maxLength={200}
                  required
                  onChange={(e) => edit({ title: e.target.value })}
                />
              </label>
              <label>
                Notes
                <textarea
                  className="planner-input mt-2 block"
                  rows={4}
                  maxLength={10000}
                  value={item.notes}
                  onChange={(e) => edit({ notes: e.target.value })}
                />
              </label>
              <TagPicker
                session={session}
                value={tagIds ?? item.tagIds}
                onChange={editTags}
                disabled={busy}
              />
            </>
          )}
          {moving && (
            <>
              <label>
                Destination year
                <input
                  className="planner-input mt-2"
                  inputMode="numeric"
                  maxLength={4}
                  value={item.year}
                  onChange={(e) => edit({ year: e.target.value })}
                />
              </label>
              {originalDate && (
                <>
                  <p className="font-normal">Original target date: {originalDate}</p>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="size-5 accent-primary"
                      checked={cleared}
                      onChange={(e) => {
                        setCleared(e.target.checked);
                        setBadDate(false);
                        edit({ targetDate: null });
                      }}
                    />
                    Clear target date
                  </label>
                </>
              )}
            </>
          )}
          {!quick && !cleared && (
            <label>
              {moving ? "New target date" : "Target date"}
              <input
                type="date"
                className="planner-input mt-2 block"
                min={validYear ? item.year + "-01-01" : undefined}
                max={validYear ? item.year + "-12-31" : undefined}
                value={item.targetDate ?? ""}
                onInput={(e) => setBadDate(e.currentTarget.validity.badInput)}
                onChange={(e) => edit({ targetDate: e.target.value || null })}
              />
            </label>
          )}
        </fieldset>
        {checked && problem && (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        )}
        {error && (
          <div role="alert" className="grid min-w-0 gap-2 text-sm text-destructive">
            {!stale ? (
              // The catalog was refreshed; the lost tag stays in the draft for review.
              isTagAssignmentError(error) ? (
                error.message
              ) : (
                "Could not save. Check your changes and try again."
              )
            ) : refreshFailed ? (
              <>
                <p>Could not load the latest version.</p>
                <Button type="button" variant="outline" onClick={retry}>
                  Refresh year
                </Button>
              </>
            ) : current ? (
              <>
                <p>Another save changed this milestone. Review the latest version below.</p>
                <p className="whitespace-pre-wrap">
                  {current.title} · {current.targetDate ?? "No target date"} ·{" "}
                  {current.done ? "Done" : "Open"}
                  {"\n"}
                  {current.notes}
                </p>
                {current.tagIds.length ? (
                  <TagLabels session={session} tagIds={current.tagIds} />
                ) : null}
                {action === "edit" && item.revision > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => edit({ revision: current.revision, done: current.done })}
                  >
                    Keep my draft
                  </Button>
                ) : (
                  <p>Cancel to review the saved version before trying again.</p>
                )}
              </>
            ) : (
              <p>This milestone is no longer in this year.</p>
            )}
          </div>
        )}
        <div className="flex flex-row-reverse flex-wrap gap-2">
          <Button type="submit" disabled={busy || stale}>
            {busy ? "Saving…" : quick ? "Retry" : moving ? "Move milestone" : "Save"}
          </Button>
          <Button type="button" variant="outline" disabled={busy} onClick={cancel}>
            Cancel
          </Button>
        </div>
      </form>
    </EditorDialog>
  );
}
