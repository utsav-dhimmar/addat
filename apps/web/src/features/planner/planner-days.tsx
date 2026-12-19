import { Plus, Repeat2 } from "lucide-react";
import type { Plan, PlannerWrite, Task } from "@repo/schemas/planner";
import { weekdayOf } from "@repo/domain/planner";
import { weekDates } from "@repo/domain/iso-week";
import { weekdays } from "@/features/planner/planner-editor";

type Start = (draft: PlannerWrite, immediate?: boolean) => void;
type Props = { plan: Plan; start: Start };
const link =
  "cursor-pointer py-1 text-sm font-semibold text-primary underline-offset-4 hover:underline";
const dayLabel = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

function TaskRow({ row, start }: { row: Task; start: Start }) {
  const { id, date, title, done, revision, templateId, templateRevision, skipped } = row;
  const source = templateRevision === null ? {} : { templateRevision };
  const one = { kind: "task" as const, id, value: { title, date, done, revision, ...source } };
  function change(action: "rename" | "skip" | "complete") {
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
                : { ...base, action, done: !done },
        },
        action !== "rename",
      );
    } else if (action === "complete") start({ ...one, value: { ...one.value, done: !done } }, true);
    else start(one);
  }
  return (
    <li className="grid min-w-0 gap-1 border-t border-ink/15 py-3 text-sm">
      <label className="flex min-w-0 items-start gap-2">
        {!skipped && (
          <input
            type="checkbox"
            checked={done}
            className="mt-0.5 size-4 shrink-0 accent-primary"
            onChange={() => change("complete")}
          />
        )}
        <span className={done ? "line-through text-muted-foreground" : ""}>{title}</span>
      </label>
      {templateId && (
        <span className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          <Repeat2 aria-hidden size={13} />
          Weekly
        </span>
      )}
      <div className="flex flex-wrap gap-x-3">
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
          !done && (
            <button className={link} onClick={() => change("skip")}>
              {skipped ? "Restore" : "Skip"}
            </button>
          )
        ) : (
          <button
            className={link + " text-madder"}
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
export function PlannerDays({ plan, start }: Props) {
  return (
    <div className="grid min-w-0 gap-px overflow-hidden rounded-xl bg-border ring-1 ring-border xl:grid-cols-7">
      {plan.dates.map((date, i) => {
        const today = date === plan.today;
        const tasks = plan.tasks.filter((t) => t.date === date);
        const visible = tasks.filter((t) => !t.skipped),
          skipped = tasks.filter((t) => t.skipped);
        return (
          <section
            key={date}
            className={
              "min-w-0 p-3 [overflow-wrap:anywhere] sm:p-4 xl:min-h-64 xl:p-3 " +
              (today ? "bg-neel" : "bg-card")
            }
          >
            <h3 className="mb-2 flex flex-wrap items-center justify-between gap-1 xl:block">
              <span className="block text-sm font-semibold">{weekdays[i]}</span>
              <time className="font-display text-2xl" dateTime={date}>
                {dayLabel.format(new Date(date))}
              </time>
              {today && (
                <span className="block w-fit rounded bg-marigold px-1.5 text-xs font-semibold">
                  Today
                </span>
              )}
            </h3>
            <ul>
              {visible.map((row) => (
                <TaskRow key={row.id} row={row} start={start} />
              ))}
            </ul>
            {skipped.length > 0 && (
              <>
                <h4 className="text-sm font-semibold">Skipped</h4>
                <ul>
                  {skipped.map((row) => (
                    <TaskRow key={row.id} row={row} start={start} />
                  ))}
                </ul>
              </>
            )}
            <button
              className={link + " flex items-center gap-1"}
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
export function Templates({ plan, start }: Props) {
  return (
    <section className="border-t border-ink/20 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-3xl">Weekday templates</h2>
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
      <p className="mb-4 text-sm text-muted-foreground">
        Repeat a task each week. To change weekdays, stop the old template and start a new one.
      </p>
      {plan.templates.map((s) => {
        const first = s.start > plan.today ? s.start : plan.today;
        const date = weekDates(first, weekdayOf(first) > s.weekday ? 1 : 0)[s.weekday - 1] ?? first;
        const title = s.titles.findLast((t) => t.date <= date)?.title ?? "";
        function edit(stop: boolean) {
          start({
            kind: "schedule",
            id: s.id,
            value: stop
              ? { revision: s.revision, date, action: "stop" }
              : { revision: s.revision, date, action: "rename", title },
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
              {s.stop && <p>Stops {s.stop}</p>}
            </div>
            {(!s.stop || date < s.stop) && (
              <div className="flex flex-wrap gap-4">
                <button className={link} onClick={() => edit(false)}>
                  Rename template
                </button>
                <button className={link} onClick={() => edit(true)}>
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
