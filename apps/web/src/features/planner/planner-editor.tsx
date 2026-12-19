import type { Plan, PlannerWrite } from "@repo/schemas/planner";
import { weekdayOf } from "@repo/domain/planner";
import { Button } from "@repo/ui/components/button";
import { RequestError } from "@/shared/http/request.types";

const input =
  "mt-1 block w-full min-w-0 rounded-lg border border-ink/30 bg-card px-3 py-2 font-normal";
const heading: Record<PlannerWrite["kind"], string> = {
  text: "Weekly plan",
  task: "One-off task",
  delete: "Delete task",
  create: "New weekday template",
  schedule: "Change template",
  occurrence: "This date only",
};

function conflict(plan: Plan, w: PlannerWrite) {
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
            " · ",
          ),
          revision: row.revision,
        };
      return;
    }
    default: {
      const s = plan.templates.find((t) => t.id === w.id);
      if (s)
        return {
          summary:
            s.titles.map((t) => t.date + " " + t.title).join(", ") +
            (s.stop ? " · Stops " + s.stop : ""),
          revision: s.revision,
        };
    }
  }
}

/** Keep the original revision with the draft until the owner has reviewed a conflict. */
export function PlannerEditor({
  quick,
  plan,
  draft: w,
  setDraft,
  save,
  cancel,
  error,
  busy,
}: {
  quick: boolean;
  plan: Plan;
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
  const action = w.kind === "schedule" ? w.value.action : undefined;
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
  return (
    <form
      className="grid min-w-0 gap-4 rounded-xl border border-primary/30 bg-card p-4 shadow-sm sm:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy && !stale && !invalid) save();
      }}
    >
      <h2 tabIndex={-1} ref={focusEditor} className="font-display text-2xl">
        {heading[w.kind]}
        {action === "stop" ? " · Stop" : action === "rename" ? " · Rename" : ""}
      </h2>
      {!quick && (
        <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
          {w.kind === "text" &&
            (w.value.focus !== undefined ? (
              <label className="sm:col-span-2">
                Focus of the Week
                <input
                  className={input}
                  maxLength={200}
                  value={w.value.focus}
                  onChange={(e) => setDraft({ ...w, value: { ...w.value, focus: e.target.value } })}
                />
              </label>
            ) : (
              <label className="sm:col-span-2">
                Weekly notes
                <textarea
                  rows={5}
                  className={input}
                  maxLength={10000}
                  value={w.value.notes}
                  onChange={(e) => setDraft({ ...w, value: { ...w.value, notes: e.target.value } })}
                />
              </label>
            ))}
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
            <p className="sm:col-span-2">
              Choose a {weekdays[template.weekday - 1]} covered by this template.{" "}
              {action === "stop"
                ? "This date and later dates will lose skipped and untouched tasks. Completed and individually renamed tasks will remain as one-offs. Later schedule changes will be cancelled."
                : "Later scheduled titles still apply."}
            </p>
          )}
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
          ) : error instanceof RequestError && error.status === 400 ? (
            "Check the fields and scheduled dates."
          ) : (
            "Could not save. Check the details and try again."
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy || invalid || stale} type="submit">
          {busy ? "Saving…" : automatic ? "Retry" : "Save"}
        </Button>
        <Button variant="outline" type="button" disabled={busy} onClick={cancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function focusEditor(el: HTMLHeadingElement | null) {
  el?.focus();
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
