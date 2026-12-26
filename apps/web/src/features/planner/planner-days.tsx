import { cn } from "@repo/ui/lib/utils";
import { Plus, Repeat2 } from "lucide-react";
import type { Plan, PlannerWrite, Task } from "@repo/schemas/planner";
import { weekdayOf } from "@repo/domain/planner";
import { weekDates } from "@repo/domain/iso-week";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { TagLabels } from "@/features/tags/tag-assignment";
import { TagSchedule, weekdays } from "@/features/planner/planner-editor";

type Start = (draft: PlannerWrite, immediate?: boolean) => void;
type Props = { plan: Plan; start: Start; session: VerifiedSession };
const link =
  "min-h-11 rounded-lg px-2 text-sm font-semibold text-primary underline-offset-4 hover:underline";
const dayLabel = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

/** A row's tags. For a template date it also says whether they are that date's own or follow the template. */
function RowTags({ row, session }: { row: Task; session: VerifiedSession }) {
  const individual = !!row.templateId && row.tagOverride;
  // Inherited tags without a selection read as nothing: there is nothing to tell apart.
  const note = individual
    ? row.tagIds.length
      ? "this date only"
      : "No tags this date"
    : row.tagIds.length && row.templateId
      ? "weekly tags"
      : null;
  if (!note) return <TagLabels session={session} tagIds={row.tagIds} className="mt-0.5" />;
  return (
    <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
      {row.tagIds.length ? <TagLabels session={session} tagIds={row.tagIds} /> : null}
      <span className="text-xs text-muted-foreground">{note}</span>
    </div>
  );
}

function TaskRow({ row, start, session }: { row: Task; start: Start; session: VerifiedSession }) {
  const { id, date, title, done, revision, templateId, templateRevision, skipped, tagIds } = row;
  const source = templateRevision === null ? {} : { templateRevision };
  // Tags are sent only when the owner changes them, so a toggle or a move keeps the selection.
  const one = { kind: "task" as const, id, value: { title, date, done, revision, ...source } };
  function change(action: "rename" | "skip" | "complete" | "setTags" | "resetTags") {
    if (templateId && templateRevision !== null) {
      const base = { revision, templateRevision };
      start(
        {
          kind: "occurrence",
          id: templateId,
          date,
          value:
            action === "rename"
              ? { ...base, action, title }
              : action === "skip"
                ? { ...base, action, skipped: !skipped }
                : action === "complete"
                  ? { ...base, action, done: !done }
                  : action === "setTags"
                    ? { ...base, action, tagIds }
                    : { ...base, action },
        },
        action === "complete" || action === "skip",
      );
    } else if (action === "complete") start({ ...one, value: { ...one.value, done: !done } }, true);
    else start(one);
  }
  return (
    <li className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 border-t py-1 text-sm sm:border-0">
      <div className="min-w-0 flex-1 basis-32">
        <label className="flex min-h-11 min-w-0 items-center gap-3 text-base">
          {!skipped && (
            <input
              type="checkbox"
              checked={done}
              className="size-5 shrink-0 accent-primary"
              onChange={() => change("complete")}
            />
          )}
          <span className={done ? "line-through text-muted-foreground" : ""}>{title}</span>
        </label>
        <RowTags row={row} session={session} />
      </div>
      {templateId && (
        <span className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          <Repeat2 aria-hidden size={13} />
          Weekly
        </span>
      )}
      <div className="ml-auto flex flex-wrap gap-x-1">
        {!skipped && (
          <button
            className={link}
            aria-label={(templateId ? "Rename once " : "Edit ") + title}
            onClick={() => change("rename")}
          >
            {templateId ? "Rename once" : "Edit"}
          </button>
        )}
        {templateId ? (
          <>
            {/* A completed or skipped date must be reopened or restored before its tags change. */}
            {!done && !skipped && (
              <button
                className={link}
                aria-label={"Tags once " + title}
                onClick={() => change("setTags")}
              >
                Tags once
              </button>
            )}
            {!done && !skipped && row.tagOverride && (
              <button
                className={link}
                aria-label={"Use template tags for " + title}
                onClick={() => change("resetTags")}
              >
                Use template tags
              </button>
            )}
            {!done && (
              <button className={link} onClick={() => change("skip")}>
                {skipped ? "Restore" : "Skip"}
              </button>
            )}
          </>
        ) : (
          <button
            className={cn(link, "text-destructive")}
            aria-label={"Delete " + title}
            onClick={() => {
              if (window.confirm("Delete “" + title + "”?"))
                start(
                  {
                    kind: "delete",
                    id,
                    value: {
                      revision: String(revision),
                      ...(templateRevision === null
                        ? {}
                        : { templateRevision: String(templateRevision) }),
                    },
                  },
                  true,
                );
            }}
          >
            Delete
          </button>
        )}
      </div>
    </li>
  );
}

/** A date button and the global creation action both open a dated one-off. */
export function newTask(date: string): PlannerWrite {
  return {
    kind: "task",
    id: crypto.randomUUID(),
    value: { date, revision: 0, title: "", done: false },
  };
}

/** Present seven ordered date sections and a separate restore list for each day. */
export function PlannerDays({ plan, start, session }: Props) {
  return (
    <div className="min-w-0 divide-y border-y">
      {plan.dates.map((date, i) => {
        const today = date === plan.today;
        const tasks = plan.tasks.filter((t) => t.date === date);
        const visible = tasks.filter((t) => !t.skipped),
          skipped = tasks.filter((t) => t.skipped);
        return (
          <section
            key={date}
            className={
              "grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 px-2 py-2 sm:grid-cols-[10rem_minmax(0,1fr)_auto] sm:px-4 " +
              (today ? "bg-neel/60" : "bg-card")
            }
          >
            <h3 className="flex min-h-12 flex-wrap items-center gap-x-2 sm:block sm:py-1">
              <span className="block text-base font-semibold">{weekdays[i]}</span>
              <time className="text-sm font-normal text-muted-foreground" dateTime={date}>
                {dayLabel.format(new Date(date))}
              </time>
              {today && (
                <span className="inline-block rounded bg-marigold px-1.5 text-xs font-semibold sm:ml-2">
                  Today
                </span>
              )}
            </h3>
            <div className="col-span-full row-start-2 min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1">
              <ul className="divide-y">
                {visible.map((row) => (
                  <TaskRow key={row.id} row={row} start={start} session={session} />
                ))}
              </ul>
              {skipped.length > 0 && (
                <>
                  <h4 className="text-sm font-semibold">Skipped</h4>
                  <ul>
                    {skipped.map((row) => (
                      <TaskRow key={row.id} row={row} start={start} session={session} />
                    ))}
                  </ul>
                </>
              )}
            </div>
            <button
              className={
                link +
                " col-start-2 row-start-1 flex items-center gap-1 hover:bg-muted sm:col-start-3"
              }
              aria-label={"Add task on " + weekdays[i]}
              onClick={() => start(newTask(date))}
            >
              <Plus aria-hidden size={15} />
              Add
            </button>
          </section>
        );
      })}
    </div>
  );
}

/** Show effective dates even for templates whose first week is still ahead. */
export function Templates({ plan, start, session }: Props) {
  return (
    <section className="pt-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>Weekday templates</h2>
        <button
          className={link}
          onClick={() =>
            start({
              kind: "create",
              id: crypto.randomUUID(),
              value: {
                revision: 0,
                weekday: weekdayOf(plan.today),
                start: plan.today,
                title: "",
              },
            })
          }
        >
          + New template
        </button>
      </div>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">
        Repeat a task each week. To change weekdays, stop the old template and start a new one.
      </p>
      {plan.templates.map((s) => {
        const first = s.start > plan.today ? s.start : plan.today;
        const date = weekDates(first, weekdayOf(first) > s.weekday ? 1 : 0)[s.weekday - 1] ?? first;
        const title = s.titles.findLast((t) => t.date <= date)?.title ?? "";
        function edit(kind: "rename" | "tags" | "stop") {
          start({
            kind: "schedule",
            id: s.id,
            value:
              kind === "stop"
                ? { revision: s.revision, date, action: "stop" }
                : kind === "rename"
                  ? { revision: s.revision, date, action: "rename", title }
                  : {
                      revision: s.revision,
                      date,
                      action: "setTags",
                      tagIds: s.tags.findLast((t) => t.date <= date)?.tagIds ?? [],
                    },
          });
        }
        return (
          <article
            key={s.id}
            className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-3 [overflow-wrap:anywhere]"
          >
            <div className="min-w-0">
              <h3 className="font-semibold">Every {weekdays[s.weekday - 1]}</h3>
              {s.titles.map((t) => (
                <p key={t.date}>
                  {t.title} · From {t.date}
                </p>
              ))}
              <TagSchedule session={session} tags={s.tags} className="mt-0.5" />
              {s.stop && <p>Stops {s.stop}</p>}
            </div>
            {(!s.stop || date < s.stop) && (
              <div className="flex flex-wrap gap-4">
                <button className={link} onClick={() => edit("rename")}>
                  Rename template
                </button>
                <button className={link} onClick={() => edit("tags")}>
                  Change tags
                </button>
                <button className={link} onClick={() => edit("stop")}>
                  Stop template
                </button>
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
