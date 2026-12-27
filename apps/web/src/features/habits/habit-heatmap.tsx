import { useMemo, useId, useState } from "react";
import type { KeyboardEvent } from "react";
import { habitYear, habitYears } from "@repo/domain/habit-calendar";
import type { CalendarEntry, DayStatus } from "@repo/domain/habit-calendar";
import { lastEligibleDate } from "@repo/domain/habit-streaks";
import type { HabitPeriod } from "@repo/domain/habit-streaks";
import { Field, FieldLabel } from "@repo/ui/components/field";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { cssVars } from "@/layout/motion";
import { dayDescription, dayLabel, formatHabitDate } from "@/features/habits/habit-display";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Weekdays from Monday, the first row of the grid. */
const WEEKDAYS = [
  ["Mon", "Monday"],
  ["Tue", "Tuesday"],
  ["Wed", "Wednesday"],
  ["Thu", "Thursday"],
  ["Fri", "Friday"],
  ["Sat", "Saturday"],
  ["Sun", "Sunday"],
] as const;

/** Dates between the focused cell and the one each arrow names: a week across, a day down. */
const STEPS: Readonly<Record<string, number>> = {
  ArrowLeft: -7,
  ArrowRight: 7,
  ArrowUp: -1,
  ArrowDown: 1,
};

const LEGEND: ReadonlyArray<readonly [state: DayStatus, label: string]> = [
  ["complete", "Complete"],
  ["incomplete", "Incomplete"],
  ["missing", "No entry"],
  ["ineligible", "Not tracked"],
];

/** The four cell states in words beside swatches drawn exactly as the grid draws them. */
function HeatLegend() {
  return (
    <ul
      aria-label="Legend"
      className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
    >
      {LEGEND.map(([state, label]) => (
        <li key={state} className="flex items-center gap-1.5">
          <span
            data-slot="heat-cell"
            data-state={state}
            aria-hidden="true"
            className="heat-cell size-3"
          />
          {label}
        </li>
      ))}
    </ul>
  );
}

/** The calendar can load while its parent reads the confirmed snapshot. */
export default function HabitHeatmapPanel({
  period,
  entries,
}: {
  period: HabitPeriod;
  entries: readonly CalendarEntry[] | undefined;
}) {
  return entries ? <HabitHeatmap period={period} entries={entries} /> : null;
}

/**
 * The read-only yearly calendar of one habit. Weeks run across as columns from
 * Monday and every date is a cell that keyboard, pointer, touch and assistive
 * technology can inspect; corrections stay in the range editor. The year
 * follows the latest eligible one across January 1 until an earlier year is
 * chosen. It only reads the entries it is given and never fetches.
 */
function HabitHeatmap({
  period,
  entries,
}: {
  period: HabitPeriod;
  entries: readonly CalendarEntry[];
}) {
  const id = useId();
  // Undefined while following the latest year; an earlier choice is kept across rollover.
  const [pinnedYear, setPinnedYear] = useState<number>();
  const [inspected, setInspected] = useState<string>();
  const last = lastEligibleDate(period);
  const latestYear = Number(last.slice(0, 4));
  const years = habitYears(period);
  const year = pinnedYear ?? latestYear;
  const calendar = useMemo(() => habitYear(year, entries, period), [year, entries, period]);
  const { days, monthStarts, firstWeekday } = calendar;
  const weeks = Math.ceil((firstWeekday + days.length) / 7);
  // A day inspected in another year is not on this grid; the year's last eligible date stands in.
  const shown = inspected?.startsWith(`${year}-`)
    ? inspected
    : year === latestYear
      ? last
      : `${year}-12-31`;
  const shownIndex = days.findIndex((day) => day.date === shown);
  const shownDay = shownIndex < 0 ? undefined : days[shownIndex];
  const columns = cssVars({ "--heat-weeks": weeks });

  function move(event: KeyboardEvent<HTMLDivElement>) {
    const step = STEPS[event.key];
    const weekday = (firstWeekday + shownIndex) % 7;
    const target =
      step !== undefined
        ? shownIndex + step
        : event.key === "Home"
          ? shownIndex - weekday
          : event.key === "End"
            ? shownIndex + 6 - weekday
            : undefined;
    if (target === undefined) return;
    // The arrows would otherwise scroll the page away from the grid.
    event.preventDefault();
    const next = days[Math.min(Math.max(target, 0), days.length - 1)];
    if (!next || next.date === shown) return;
    setInspected(next.date);
    event.currentTarget.querySelector<HTMLElement>(`[data-date="${next.date}"]`)?.focus();
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <Field className="w-28">
          <FieldLabel htmlFor={`${id}-year`}>Year</FieldLabel>
          <Select
            value={year}
            onValueChange={(next) => {
              if (next === null) return;
              // Choosing the latest year returns to following it across January 1.
              setPinnedYear(next === latestYear ? undefined : next);
            }}
          >
            <SelectTrigger id={`${id}-year`} className="w-full">
              <SelectValue>{year}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {years.toReversed().map((item) => (
                  <SelectItem key={item} value={item}>
                    {item}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        <HeatLegend />
      </div>
      <div className="@container">
        {/* Months and weeks scroll together; a narrow sheet keeps its cells large enough to touch. */}
        <div className="overflow-x-auto pb-1">
          <div aria-hidden="true" className="heat-grid mb-2" style={columns}>
            {monthStarts.map((start, index) => {
              const month = MONTHS[index];
              if (month === undefined) return null;
              return (
                <span
                  key={month}
                  className="text-sm text-muted-foreground"
                  style={{
                    gridColumnStart: Math.floor((firstWeekday + start) / 7) + 2,
                    gridColumnEnd: "span 1",
                  }}
                >
                  {month}
                </span>
              );
            })}
          </div>
          <div role="grid" aria-label={`${year} calendar`} onKeyDown={move}>
            {WEEKDAYS.map(([short, long], row) => (
              <div key={long} role="row" className="heat-grid" style={columns}>
                <div
                  role="rowheader"
                  aria-label={long}
                  className="text-sm self-center text-muted-foreground"
                >
                  {short}
                </div>
                {Array.from(
                  { length: weeks },
                  (_, week) => days[week * 7 + row - firstWeekday],
                ).map((day, week) =>
                  day ? (
                    <div
                      key={day.date}
                      role="gridcell"
                      className="heat-cell"
                      data-state={day.status}
                      data-date={day.date}
                      data-inspected={day.date === shown ? "true" : undefined}
                      tabIndex={day.date === shown ? 0 : -1}
                      aria-label={dayLabel(day, period)}
                      aria-current={
                        period.archivedDate === null && day.date === period.today
                          ? "date"
                          : undefined
                      }
                      onFocus={() => setInspected(day.date)}
                      onPointerEnter={() => setInspected(day.date)}
                      onClick={() => setInspected(day.date)}
                    />
                  ) : (
                    // Dates of the neighbouring years that share the first and last weeks.
                    <div key={week} role="gridcell" aria-hidden="true" />
                  ),
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div
        role="group"
        aria-label="Day details"
        className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10"
      >
        <time dateTime={shown} className="font-medium">
          {formatHabitDate(shown)}
        </time>
        <p className="text-xs text-muted-foreground">
          {shownDay ? dayDescription(shownDay, period) : ""}
        </p>
      </div>
    </div>
  );
}
