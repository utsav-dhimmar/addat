import { useMemo } from "react";
import { isoWeek } from "@repo/domain/iso-week";
import { cn } from "@repo/ui/lib/utils";
import { cssVars } from "@/layout/motion";
import type { LocalDay } from "@/shared/local-day";
import { yearProgress } from "@/shared/year-progress";
import type { YearProgress } from "@/shared/year-progress";

const CENTER = 100;
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

interface DialTick {
  readonly id: string;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly width: number;
  readonly elapsed: boolean;
}

interface DialMonth {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly name: string;
  readonly current: boolean;
}

/** Degrees to viewBox coordinates. 0° is twelve o'clock and the dial runs clockwise. */
function point(degrees: number, radius: number) {
  const radians = ((degrees - 90) * Math.PI) / 180;
  return { x: CENTER + radius * Math.cos(radians), y: CENTER + radius * Math.sin(radians) };
}

function tick(
  id: string,
  degrees: number,
  inner: number,
  width: number,
  elapsed: boolean,
): DialTick {
  const from = point(degrees, inner);
  const to = point(degrees, 97);
  return { id, x1: from.x, y1: from.y, x2: to.x, y2: to.y, width, elapsed };
}

/** One tick per day: a fine ring of 365 or 366 marks. */
function dayTicks(year: YearProgress): DialTick[] {
  const step = 360 / year.daysInYear;
  return Array.from({ length: year.daysInYear }, (_, index) =>
    tick(`day-${index}`, (index + 0.5) * step, 90, 0.7, index < year.dayOfYear),
  );
}

/** One tick per month for the small mark, where 365 lines would close into a disc. */
function monthTicks(year: YearProgress): DialTick[] {
  return year.monthStarts.map((start, index) => {
    const length = year.monthLengths[index] ?? 0;
    const degrees = ((start + length / 2) / year.daysInYear) * 360;
    return tick(`month-${index}`, degrees, 88, 2.4, start < year.dayOfYear);
  });
}

function monthLabels(year: YearProgress): DialMonth[] {
  return year.monthStarts.map((start, index) => {
    const length = year.monthLengths[index] ?? 0;
    const at = point(((start + length / 2) / year.daysInYear) * 360, 75);
    return {
      id: `label-${index}`,
      x: at.x,
      y: at.y,
      name: MONTHS[index] ?? "",
      current: index + 1 === year.month,
    };
  });
}

type YearDialProps = {
  day: LocalDay;
  /** `full` names the date in the centre; `mark` is the bare ring for tight spaces. */
  detail?: "full" | "mark";
  className?: string;
};

/**
 * The year as a dial: one tick per day, the days already lived inked in and
 * today pinned in marigold. It only reads the date it is given, never fetches,
 * and announces the same facts to assistive technology that it draws.
 */
export function YearDial({ day, detail = "full", className }: YearDialProps) {
  const year = useMemo(() => yearProgress(day.year, day.month, day.day), [day]);
  const ticks = useMemo(
    () => (detail === "full" ? dayTicks(year) : monthTicks(year)),
    [year, detail],
  );
  const months = useMemo(() => monthLabels(year), [year]);
  const date = new Date(day.year, day.month - 1, day.day);
  const weekday = date.toLocaleDateString("en-US", { weekday: "long" });
  const month = date.toLocaleDateString("en-US", { month: "long" });
  const week = isoWeek(day.iso).weekNumber;
  const todayAngle = (year.dayOfYear / year.daysInYear) * 360;
  const hand = point(todayAngle, 84);
  const tip = point(todayAngle, 99);

  return (
    <div
      role="img"
      aria-label={`${weekday}, ${month} ${day.day}: day ${year.dayOfYear} of ${year.daysInYear}`}
      className={cn("@container relative aspect-square w-full", className)}
    >
      <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false" className="size-full">
        <circle
          cx={CENTER}
          cy={CENTER}
          r={64}
          fill="none"
          stroke="currentColor"
          strokeWidth={0.6}
          opacity={0.22}
        />
        <g className="dial-ring">
          {ticks.map((item) => (
            <line
              key={item.id}
              x1={item.x1}
              y1={item.y1}
              x2={item.x2}
              y2={item.y2}
              stroke="currentColor"
              strokeWidth={item.width}
              strokeLinecap="round"
              opacity={item.elapsed ? 0.94 : 0.3}
            />
          ))}
          {detail === "full"
            ? months.map((item) => (
                <text
                  key={item.id}
                  x={item.x}
                  y={item.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={6.2}
                  letterSpacing={0.6}
                  className={cn(
                    "font-mono font-medium",
                    item.current ? "fill-marigold" : "fill-current opacity-55",
                  )}
                >
                  {item.name}
                </text>
              ))
            : null}
        </g>
        {detail === "mark" ? (
          <circle cx={CENTER} cy={CENTER} r={3} className="fill-marigold" />
        ) : null}
        <g className="dial-today">
          <line
            x1={hand.x}
            y1={hand.y}
            x2={tip.x}
            y2={tip.y}
            className="stroke-marigold"
            strokeWidth={2.6}
            strokeLinecap="round"
          />
          <circle cx={hand.x} cy={hand.y} r={3} className="fill-marigold" />
        </g>
      </svg>
      {detail === "full" ? (
        <div
          aria-hidden="true"
          className="absolute inset-[20%] flex flex-col items-center justify-center text-center"
        >
          <span className="eyebrow text-[4.2cqw] tracking-[0.14em] text-khadi/75">
            {weekday} · {month}
          </span>
          <span
            style={cssVars({ "--dial-value": year.day })}
            className="dial-count font-display text-[27cqw] leading-none text-khadi"
          />
          <span className="eyebrow text-[4.2cqw] tracking-[0.14em] text-marigold">
            Day {year.dayOfYear} / {year.daysInYear} · W{week}
          </span>
        </div>
      ) : null}
    </div>
  );
}
