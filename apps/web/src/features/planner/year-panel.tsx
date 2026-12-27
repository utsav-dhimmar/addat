import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Flag } from "lucide-react";
import { Button } from "@repo/ui/components/button";
import { firstYear, lastYear } from "@repo/schemas/milestone";
import type { Milestone } from "@repo/schemas/milestone";
import { milestoneProgress } from "@repo/domain/milestone";
import { useVerifiedSession } from "@/features/auth/access-gate";
import { discard } from "@/features/planner/planner-heading";
import type { useYear, useMilestoneSave } from "@/features/planner/milestone-queries";
import { MilestoneEditor } from "@/features/planner/milestone-editor";
import type { Draft } from "@/features/planner/milestone-editor";
import { TagLabels } from "@/features/tags/tag-assignment";

const dateLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** Renders navigation, confirmed milestones and the editor for the active year. */
export default function YearPanel({
  query,
  mutation,
  draft,
  setDraft,
}: {
  query: ReturnType<typeof useYear>;
  mutation: ReturnType<typeof useMilestoneSave>;
  draft: Draft | undefined;
  setDraft: (draft: Draft | undefined) => void;
}) {
  const session = useVerifiedSession();
  const { selected, select, plan, error, retry } = query;
  const [notice, setNotice] = useState("");
  const origin = useRef<HTMLElement | null>(null);
  const add = useRef<HTMLButtonElement>(null);
  const busy = mutation.isPending;
  const progress = plan && milestoneProgress(plan);
  function close() {
    setDraft(undefined);
    mutation.reset();
    if (origin.current?.isConnected) origin.current.focus();
    else add.current?.focus();
  }
  function navigate(year?: string) {
    if (busy || (draft && !discard())) return;
    setDraft(undefined);
    mutation.reset();
    setNotice("");
    select(year);
  }
  function save(edit: Draft) {
    const { id, revision, year, title, notes, targetDate, done } = edit.item;
    // A toggle or a move leaves the tags out, so the saved selection is kept.
    const value = {
      revision,
      year,
      title,
      notes,
      targetDate,
      done,
      ...(edit.tagIds === undefined ? {} : { tagIds: edit.tagIds }),
    };
    mutation.mutate(edit.action === "delete" ? { id, remove: value.revision } : { id, value }, {
      onSuccess: () => {
        setNotice(
          edit.action === "move"
            ? "Moved to " + value.year
            : edit.action === "delete"
              ? "Milestone deleted"
              : "Milestone saved",
        );
        close();
      },
    });
  }
  function start(action: Draft["action"], item: Milestone) {
    if (busy || (draft && !discard())) return;
    if (
      action === "delete" &&
      !window.confirm(
        "Delete “" +
          item.title +
          "” from " +
          item.year +
          "?\n" +
          (item.done ? "Done" : "Open") +
          " · " +
          (item.targetDate ?? "No target date"),
      )
    )
      return;
    origin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    mutation.reset();
    setNotice("");
    const edit = {
      action,
      item: action === "toggle" ? { ...item, done: !item.done } : item,
      originalDate: item.targetDate,
    };
    setDraft(edit);
    if (action === "toggle" || action === "delete") save(edit);
  }
  return (
    <>
      <div className="flex items-center md:justify-self-end">
        {selected && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="icon"
              variant="outline"
              aria-label="Previous year"
              disabled={busy || selected === firstYear}
              onClick={() => navigate(String(Number(selected) - 1).padStart(4, "0"))}
            >
              <ChevronLeft />
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => navigate()}>
              This year
            </Button>
            <Button
              size="icon"
              variant="outline"
              aria-label="Next year"
              disabled={busy || selected === lastYear}
              onClick={() => navigate(String(Number(selected) + 1).padStart(4, "0"))}
            >
              <ChevronRight />
            </Button>
          </div>
        )}
      </div>
      <div className="col-span-full grid min-w-0 grid-cols-1 gap-6">
        {error ? (
          <div role="alert">
            Could not refresh this year.{" "}
            <Button variant="outline" onClick={() => void retry()}>
              Retry
            </Button>
          </div>
        ) : (
          !plan && <p role="status">Loading milestones…</p>
        )}
        {plan && progress && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2>Milestones for {plan.year}</h2>
              <Button
                ref={add}
                disabled={busy}
                onClick={() =>
                  start("edit", {
                    id: crypto.randomUUID(),
                    year: plan.year,
                    title: "",
                    notes: "",
                    targetDate: null,
                    done: false,
                    revision: 0,
                    tagIds: [],
                  })
                }
              >
                <Plus />
                Add milestone
              </Button>
            </div>
            <div className="min-w-0 overflow-hidden rounded-xl border bg-card">
              <div className="flex flex-wrap items-center gap-4 bg-neel/50 px-4 py-4 sm:px-5">
                <span className="text-sm font-semibold tabular-nums" aria-live="polite">
                  {progress.completed} of {progress.rows.length} done
                </span>
                <div
                  className="h-2 min-w-12 flex-1 overflow-hidden rounded-full bg-primary/10"
                  aria-hidden="true"
                >
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{
                      width: (100 * progress.completed) / (progress.rows.length || 1) + "%",
                    }}
                  />
                </div>
              </div>
              {progress.rows.length === 0 ? (
                <div className="grid justify-items-center gap-2 px-4 py-10 text-center">
                  <Flag className="mb-1 text-primary" aria-hidden="true" />
                  <p className="font-semibold">No milestones yet</p>
                  <p className="text-sm text-muted-foreground">
                    Add a goal for {plan.year}. You can choose a target date later.
                  </p>
                </div>
              ) : (
                <ul className="ledger">
                  {progress.rows.map((item) => (
                    <li
                      key={item.id}
                      className="flex min-w-0 flex-wrap items-start gap-x-4 gap-y-2 px-4 py-4 sm:px-5"
                    >
                      <div className="min-w-0 flex-1 basis-72 wrap-anywhere">
                        <label className="flex items-start gap-3 font-semibold">
                          <input
                            type="checkbox"
                            checked={item.done}
                            aria-disabled={busy}
                            className="mt-0.5 size-5 shrink-0 accent-primary"
                            onChange={() => start("toggle", item)}
                          />
                          <span className={item.done ? "text-muted-foreground line-through" : ""}>
                            {item.title}
                          </span>
                        </label>
                        <div className="ml-8 mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                          {item.targetDate ? (
                            <time dateTime={item.targetDate}>
                              Due {dateLabel.format(new Date(item.targetDate))}
                            </time>
                          ) : (
                            "No target date"
                          )}
                          {progress.isOverdue(item) && (
                            <span className="font-semibold text-destructive">Overdue</span>
                          )}
                        </div>
                        <TagLabels session={session} tagIds={item.tagIds} className="ml-8 mt-1" />
                        {item.notes && (
                          <p className="mt-2 ml-8 whitespace-pre-wrap text-sm">{item.notes}</p>
                        )}
                      </div>
                      <div className="ml-auto flex flex-wrap">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={"Edit " + item.title}
                          onClick={() => start("edit", item)}
                          disabled={busy}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={"Move " + item.title}
                          onClick={() => start("move", item)}
                          disabled={busy}
                        >
                          Move
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive"
                          aria-label={"Delete " + item.title}
                          onClick={() => start("delete", item)}
                          disabled={busy}
                        >
                          Delete
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p
              role="status"
              className={notice || busy ? "text-sm text-muted-foreground" : "sr-only"}
            >
              {busy ? "Saving…" : notice}
            </p>
            {draft &&
              (!(draft.action === "toggle" || draft.action === "delete") || mutation.isError) && (
                <MilestoneEditor
                  draft={draft}
                  plan={plan}
                  session={session}
                  busy={busy}
                  error={mutation.error}
                  refreshFailed={error}
                  retry={() => void retry()}
                  cancel={close}
                  save={() => save(draft)}
                  update={(next) => {
                    if (next.item.revision !== draft.item.revision) mutation.reset();
                    setDraft(next);
                  }}
                />
              )}
          </>
        )}
      </div>
    </>
  );
}
