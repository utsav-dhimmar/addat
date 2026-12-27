import { EditorDialog } from "@repo/ui/components/editor-dialog";
import type { Plan, PlannerWrite, Schedule } from "@repo/schemas/planner";
import { weekdayOf } from "@repo/domain/planner";
import { Button } from "@repo/ui/components/button";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { isTagAssignmentError, TagLabels } from "@/features/tags/tag-assignment";
import { TagPicker } from "@/features/tags/tag-picker";
import { RequestError } from "@/shared/http/request.types";

const input = "planner-input mt-2 block";
const heading: Record<PlannerWrite["kind"], string> = {
  text: "Weekly plan",
  task: "One-off task",
  delete: "Delete task",
  create: "New weekday template",
  schedule: "Change template",
  occurrence: "This date only",
};
const suffix: Partial<Record<string, string>> = {
  stop: " (stop)",
  rename: " (rename)",
  setTags: " (tags)",
  resetTags: " (template tags)",
};

/** The dated tag changes of a template, each shown by its current tag names. */
export function TagSchedule({
  session,
  tags,
  className,
}: {
  session: VerifiedSession;
  tags: Schedule["tags"];
  className?: string;
}) {
  return (
    <div className={className}>
      {tags.map((change) => (
        <div key={change.date} className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm">
          <span>Tags from {change.date}</span>
          {change.tagIds.length ? (
            <TagLabels session={session} tagIds={change.tagIds} />
          ) : (
            <span className="text-muted-foreground">None</span>
          )}
        </div>
      ))}
    </div>
  );
}

/** The latest saved values behind a rejected write, shown for review before retrying. */
type Current = {
  summary: string;
  revision: number;
  /** A task row's effective tags, or a template's dated tag changes. */
  tags?: { tagIds: string[]; individual: boolean } | { schedule: Schedule["tags"] };
};

function conflict(plan: Plan, w: PlannerWrite): Current | undefined {
  switch (w.kind) {
    case "text":
      return {
        summary: w.value.focus !== undefined ? plan.text.focus : plan.text.notes,
        revision: plan.text.revision,
      };
    case "task":
    case "delete":
    case "occurrence": {
      const row = plan.tasks.find(
        (t) => t.id === (w.kind === "occurrence" ? w.id + "_" + w.date : w.id),
      );
      if (row)
        return {
          summary: [row.title, row.date, row.skipped ? "Skipped" : row.done ? "Done" : "Open"].join(
            ", ",
          ),
          revision: row.revision,
          tags: { tagIds: row.tagIds, individual: !!row.templateId && row.tagOverride },
        };
      return;
    }
    default: {
      const s = plan.templates.find((t) => t.id === w.id);
      if (s)
        return {
          summary:
            s.titles.map((t) => t.date + " " + t.title).join(", ") +
            (s.stop ? ", stops " + s.stop : ""),
          revision: s.revision,
          tags: { schedule: s.tags },
        };
    }
  }
}

/** The editors that take tags. A draft records a selection only once the owner changes it. */
function tagSelection(w: PlannerWrite, plan: Plan, setDraft: (value: PlannerWrite) => void) {
  if (w.kind === "task")
    return {
      value: w.value.tagIds ?? plan.tasks.find((t) => t.id === w.id)?.tagIds ?? [],
      change: (tagIds: string[]) => setDraft({ ...w, value: { ...w.value, tagIds } }),
    };
  if (w.kind === "create")
    return {
      value: w.value.tagIds ?? [],
      change: (tagIds: string[]) => setDraft({ ...w, value: { ...w.value, tagIds } }),
    };
  // The narrowed value is read once: a callback does not keep a nested narrowing.
  if (w.kind === "schedule" && w.value.action === "setTags") {
    const value = w.value;
    return {
      value: value.tagIds,
      change: (tagIds: string[]) => setDraft({ ...w, value: { ...value, tagIds } }),
    };
  }
  if (w.kind === "occurrence" && w.value.action === "setTags") {
    const value = w.value;
    return {
      value: value.tagIds,
      change: (tagIds: string[]) => setDraft({ ...w, value: { ...value, tagIds } }),
    };
  }
  return null;
}

/** A row's tags with the same wording the row itself uses. */
function CurrentTags({
  session,
  tags,
}: {
  session: VerifiedSession;
  tags: NonNullable<Current["tags"]>;
}) {
  if ("schedule" in tags) return <TagSchedule session={session} tags={tags.schedule} />;
  if (!tags.tagIds.length && !tags.individual) return null;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2">
      {tags.tagIds.length ? <TagLabels session={session} tagIds={tags.tagIds} /> : null}
      <span>
        {tags.individual
          ? tags.tagIds.length
            ? "this date only"
            : "No tags this date"
          : "weekly tags"}
      </span>
    </div>
  );
}

/** Keep the original revision with the draft until the owner has reviewed a conflict. */
export function PlannerEditor({
  quick,
  plan,
  session,
  draft: w,
  setDraft,
  save,
  cancel,
  error,
  busy,
}: {
  quick: boolean;
  plan: Plan;
  session: VerifiedSession;
  draft: PlannerWrite;
  setDraft: (value: PlannerWrite) => void;
  save: () => void;
  cancel: () => void;
  error: Error | null;
  busy: boolean;
}) {
  const stale = error instanceof RequestError && [404, 409].includes(error.status);
  const current = stale ? conflict(plan, w) : undefined;
  const template = plan.templates.find((t) => t.id === w.id);
  const action = w.kind === "schedule" || w.kind === "occurrence" ? w.value.action : undefined;
  const isTitle = "title" in w.value;
  const selectedDate =
    w.kind === "create"
      ? w.value.start
      : w.kind === "schedule" || w.kind === "task"
        ? w.value.date
        : null;
  const today = plan.today;
  const start =
    w.kind === "schedule" && template && template.start > today ? template.start : today;
  const automatic = quick;
  const invalid = isTitle && "title" in w.value && !w.value.title.trim();
  // An untouched move or toggle omits the tags, which keeps the saved selection.
  const tags = tagSelection(w, plan, setDraft);
  const weeklyField =
    w.kind === "text" &&
    (w.value.focus !== undefined ? (
      <label className="min-w-0">
        Focus of the Week
        <input
          className={input}
          maxLength={200}
          value={w.value.focus}
          onChange={(e) => setDraft({ ...w, value: { ...w.value, focus: e.target.value } })}
        />
      </label>
    ) : (
      <label className="min-w-0">
        Weekly notes
        <textarea
          rows={5}
          className={input}
          maxLength={10000}
          value={w.value.notes}
          onChange={(e) => setDraft({ ...w, value: { ...w.value, notes: e.target.value } })}
        />
      </label>
    ));
  return (
    <EditorDialog
      titleId="planner-editor-title"
      busy={busy}
      dismiss={cancel}
      title={heading[w.kind] + (action ? (suffix[action] ?? "") : "")}
    >
      <form
        className="grid min-w-0 gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy && !stale && !invalid) save();
        }}
      >
        {!quick && (
          <fieldset disabled={busy} className="grid min-w-0 gap-4 text-sm font-medium">
            {weeklyField}
            {"title" in w.value && (
              <label>
                Title
                <input
                  required
                  maxLength={200}
                  className={input}
                  value={w.value.title}
                  onChange={(e) => {
                    const title = e.target.value;
                    if (w.kind === "task") setDraft({ ...w, value: { ...w.value, title } });
                    if (w.kind === "create") setDraft({ ...w, value: { ...w.value, title } });
                    if (w.kind === "occurrence" && w.value.action === "rename")
                      setDraft({ ...w, value: { ...w.value, title } });
                    if (w.kind === "schedule" && w.value.action === "rename")
                      setDraft({ ...w, value: { ...w.value, title } });
                  }}
                />
              </label>
            )}
            {selectedDate !== null && (
              <label>
                {w.kind === "task" ? "Date" : w.kind === "create" ? "First date" : "Effective date"}
                <input
                  className={input}
                  required
                  type="date"
                  value={selectedDate}
                  min={w.kind === "task" ? undefined : start}
                  onChange={(e) => {
                    const date = e.target.value;
                    if (w.kind === "task") setDraft({ ...w, value: { ...w.value, date } });
                    if (w.kind === "create")
                      setDraft({
                        ...w,
                        value: { ...w.value, start: date, weekday: date ? weekdayOf(date) : 1 },
                      });
                    if (w.kind === "schedule") setDraft({ ...w, value: { ...w.value, date } });
                  }}
                />
              </label>
            )}
            {w.kind === "create" && (
              <p>Repeats every {weekdays[w.value.weekday - 1]} from the first date.</p>
            )}
            {w.kind === "schedule" && template && (
              <p className="min-w-0">
                Choose a {weekdays[template.weekday - 1]} covered by this template.{" "}
                {action === "stop"
                  ? "This date and later dates will lose skipped and untouched tasks. Completed, individually renamed and individually tagged tasks will remain as one-offs. Later schedule changes will be cancelled."
                  : action === "setTags"
                    ? "The tags apply from this date until the next tag change. Later scheduled titles still apply."
                    : "Later scheduled titles still apply."}
              </p>
            )}
            {w.kind === "occurrence" && action === "setTags" && (
              <p className="min-w-0">
                Changes the tags of this date only. An empty selection keeps it untagged until you
                choose Use template tags. The title is not changed.
              </p>
            )}
            {w.kind === "occurrence" && action === "resetTags" && (
              <p className="min-w-0">
                This date will follow the template&apos;s tags again. Its title is not changed.
              </p>
            )}
            {tags ? (
              <TagPicker
                session={session}
                value={tags.value}
                onChange={tags.change}
                disabled={busy}
              />
            ) : null}
            {invalid && "title" in w.value && w.value.title.length > 0 && (
              <p role="alert">Enter a nonblank title.</p>
            )}
          </fieldset>
        )}
        {error && (
          <div role="alert" className="whitespace-pre-wrap text-madder [overflow-wrap:anywhere]">
            {stale ? (
              <>
                The plan changed. Review the latest saved value before continuing.
                <p>{current?.summary ?? "This item is no longer available here."}</p>
                {current?.tags ? <CurrentTags session={session} tags={current.tags} /> : null}
                {current && w.kind === "text" && current.revision !== w.value.revision && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setDraft({ ...w, value: { ...w.value, revision: current.revision } })
                    }
                  >
                    Keep my draft
                  </Button>
                )}
                {w.kind !== "text" && <p>Cancel and reopen the latest item to edit it.</p>}
              </>
            ) : isTagAssignmentError(error) ? (
              // The catalog was refreshed; the lost tag stays in the draft for review.
              error.message
            ) : error instanceof RequestError && error.status === 400 ? (
              "Check the fields and scheduled dates."
            ) : (
              "Could not save. Check the details and try again."
            )}
          </div>
        )}
        <div className="flex flex-row-reverse flex-wrap gap-2">
          <Button disabled={busy || invalid || stale} type="submit">
            {busy ? "Saving…" : automatic ? "Retry" : "Save"}
          </Button>
          <Button variant="outline" type="button" disabled={busy} onClick={cancel}>
            Cancel
          </Button>
        </div>
      </form>
    </EditorDialog>
  );
}

export const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
