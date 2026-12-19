import type {
  Schedule,
  ScheduleEdit,
  Task,
  Exception,
  OccurrenceEdit,
} from "@repo/schemas/planner";

/** ISO weekday for a validated civil date. */
export const weekdayOf = (date: string) => new Date(date).getUTCDay() || 7;

/** Coverage is inclusive at start and exclusive at stop. */
export function covers(s: Schedule, date: string) {
  return date >= s.start && (!s.stop || date < s.stop) && weekdayOf(date) === s.weekday;
}

/** Replace only the chosen effective date. A stop cancels all changes from that date. */
export function revise(s: Schedule, edit: ScheduleEdit, today: string): Schedule | null {
  const { date } = edit;
  if (date < today || !covers(s, date)) return null;
  const titles = s.titles.filter((t) => (edit.action === "stop" ? t.date < date : t.date !== date));
  if (edit.action === "rename") titles.push({ date, title: edit.title });
  return {
    ...s,
    revision: s.revision + 1,
    stop: edit.action === "stop" ? date : s.stop,
    titles: titles.length
      ? titles.toSorted((a, b) => a.date.localeCompare(b.date))
      : s.titles.slice(0, 1),
  };
}

/** Completion snapshots take precedence over personal titles and dated defaults.
 * A stop keeps only completed or individually renamed work outside the skipped list. */
export function occurrence(s: Schedule, date: string, e?: Exception): Task | null {
  const active = covers(s, date);
  if (!active && (!e || e.skipped || !(e.personal || e.completed))) return null;
  const title = e?.completed ?? e?.personal ?? s.titles.findLast((t) => t.date <= date)?.title;
  if (!title) throw new Error("Missing scheduled title");
  return {
    id: s.id + "_" + date,
    date,
    title,
    done: !!e?.completed,
    skipped: e?.skipped ?? false,
    templateId: active ? s.id : null,
    templateRevision: s.revision,
    revision: e?.revision ?? 0,
  };
}

/** Reopening releases the snapshot. Restore keeps an individual rename. */
export function changeOccurrence(
  s: Schedule,
  date: string,
  edit: OccurrenceEdit,
  previous?: Exception,
): Exception | null {
  if (!covers(s, date)) return null;
  const row = occurrence(s, date, previous);
  if (!row || (row.skipped && edit.action !== "skip") || (row.done && edit.action === "skip"))
    return null;
  const next: Exception = {
    date,
    templateId: s.id,
    personal: null,
    completed: null,
    skipped: false,
    ...previous,
    revision: row.revision + 1,
  };
  switch (edit.action) {
    case "complete":
      next.completed = edit.done ? row.title : null;
      break;
    case "skip":
      next.skipped = edit.skipped;
      break;
    case "rename":
      next.personal = edit.title;
      if (row.done) next.completed = edit.title;
  }
  return next;
}
