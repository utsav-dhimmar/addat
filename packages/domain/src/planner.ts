import type {
  Exception,
  OccurrenceEdit,
  ScheduleEdit,
  StoredSchedule,
  Task,
} from "@repo/schemas/planner";

/** ISO weekday for a validated civil date. */
export const weekdayOf = (date: string) => new Date(date).getUTCDay() || 7;

/** Coverage is inclusive at start and exclusive at stop. */
export function covers(s: StoredSchedule, date: string) {
  return date >= s.start && (!s.stop || date < s.stop) && weekdayOf(date) === s.weekday;
}

/** Replace only the chosen effective date. Titles and tags keep separate change dates. */
const without = <T extends { date: string }>(points: T[], date: string) =>
  points.filter((p) => p.date !== date);

/** Rename or set tags from one covered date, or stop the template there. */
export function revise(
  s: StoredSchedule,
  edit: ScheduleEdit,
  today: string,
): StoredSchedule | null {
  const { date } = edit;
  if (date < today || !covers(s, date)) return null;
  if (edit.action === "rename") {
    const titles = without(s.titles, date);
    titles.push({ date, title: edit.title });
    return {
      ...s,
      revision: s.revision + 1,
      titles: titles.toSorted((a, b) => a.date.localeCompare(b.date)),
    };
  }
  if (edit.action === "setTags") {
    const tags = without(s.tags, date);
    tags.push({ date, tagIds: edit.tagIds });
    return {
      ...s,
      revision: s.revision + 1,
      tags: tags.toSorted((a, b) => a.date.localeCompare(b.date)),
    };
  }
  return stopFrom(s, date);
}

/** The most recent dated value at or before a date. */
function effective<T extends { date: string }>(points: T[], date: string) {
  return points.findLast((p) => p.date <= date);
}

/** Dated title and tag changes that resolve a date: a live schedule or a detached portion of one. */
type Dated = Pick<StoredSchedule, "titles" | "tags">;

/**
 * A stop cancels every change from that date but keeps a dated copy, because
 * the tasks that survive still need the title and tags they showed. Portions
 * detached by an earlier stop stay as they were when the stop moves.
 */
function stopFrom(s: StoredSchedule, date: string): StoredSchedule {
  const shown = effective(s.titles, date);
  if (!shown) throw new Error("Missing scheduled title");
  return {
    ...s,
    revision: s.revision + 1,
    stop: date,
    titles: s.titles.filter((t) => t.date < date),
    tags: s.tags.filter((t) => t.date < date),
    detached: [
      {
        from: date,
        to: s.stop,
        titles: [{ date, title: shown.title }, ...s.titles.filter((t) => t.date > date)],
        tags: [
          { date, tagIds: effective(s.tags, date)?.tagIds ?? [] },
          ...s.tags.filter((t) => t.date > date),
        ],
      },
      ...s.detached,
    ],
  };
}

/** The canceled portion that replaced coverage at a date, if the template was stopped before it. */
function detachedAt(s: StoredSchedule, date: string) {
  return s.detached.find((d) => d.from <= date && (d.to === null || date < d.to));
}

/** The tags in effect: those saved at completion, else the individual selection, else the dated default. */
function tagsOf(defaults: Dated | undefined, date: string, e: Exception | undefined): string[] {
  if (e?.completed) return e.completedTags ?? [];
  return e?.tags ?? effective(defaults?.tags ?? [], date)?.tagIds ?? [];
}

/**
 * Resolution for one date. A completion keeps the title and tags it had, an
 * individual title or selection replaces the defaults, and otherwise the dated
 * defaults apply. An individual selection is reported even when it equals the
 * inherited set, so the view can still tell the two apart.
 *
 * Beyond coverage, only unskipped work with something of its own survives the
 * stop: a completion, an individual title or an individual selection, even an
 * empty one. It keeps the defaults it showed, which the stop detached.
 */
export function occurrence(s: StoredSchedule, date: string, e?: Exception): Task | null {
  const active = covers(s, date);
  if (!active && (!e || e.skipped || !(e.personal || e.completed || e.tags !== null))) return null;
  const defaults = active ? s : detachedAt(s, date);
  const title = e?.completed ?? e?.personal ?? effective(defaults?.titles ?? [], date)?.title;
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
    tagIds: tagsOf(defaults, date, e),
    tagOverride: e?.tags != null,
  };
}

/** Reopening releases the snapshot. Restore keeps an individual rename and selection. */
export function changeOccurrence(
  s: StoredSchedule,
  date: string,
  edit: OccurrenceEdit,
  previous?: Exception,
): Exception | null {
  if (!covers(s, date)) return null;
  const row = occurrence(s, date, previous);
  const assignment = edit.action === "setTags" || edit.action === "resetTags";
  if (
    !row ||
    (row.skipped && edit.action !== "skip") ||
    (row.done && (edit.action === "skip" || assignment))
  )
    return null;
  const next: Exception = {
    date,
    templateId: s.id,
    personal: null,
    completed: null,
    completedTags: null,
    tags: null,
    skipped: false,
    ...previous,
    revision: row.revision + 1,
  };
  switch (edit.action) {
    case "complete":
      next.completed = edit.done ? row.title : null;
      next.completedTags = edit.done ? row.tagIds : null;
      break;
    case "skip":
      next.skipped = edit.skipped;
      break;
    case "rename":
      next.personal = edit.title;
      if (row.done) next.completed = edit.title;
      break;
    case "setTags":
      next.tags = edit.tagIds;
      break;
    case "resetTags":
      next.tags = null;
  }
  return next;
}
