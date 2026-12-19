import type { HistoryRange, HabitSummary } from "@repo/schemas/habit";
import { Card, CardContent, CardHeader } from "@repo/ui/components/card";
import { Field, FieldLabel } from "@repo/ui/components/field";
import { Separator } from "@repo/ui/components/separator";
import { useId, useState } from "react";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { HistoryEntries } from "@/features/habits/habit-entry-editor";
import { HabitProgress } from "@/features/habits/habit-progress";
import { HistoryRangeSelection } from "@/features/habits/habit-range";
import { HabitSettings } from "@/features/habits/habit-settings";

/** Owns the selected habit and range; each child owns its own form state. */
function HabitHistoryDetail({
  habit,
  today,
  session,
}: {
  habit: HabitSummary;
  today: string;
  session: VerifiedSession;
}) {
  const [range, setRange] = useState<HistoryRange>();
  return (
    <>
      <HistoryRangeSelection
        habit={habit}
        today={today}
        session={session}
        current={range}
        onLoad={setRange}
        onClear={() => setRange(undefined)}
      />
      {range ? <HistoryEntries habit={habit} range={range} session={session} /> : null}
      <Separator className="my-6" />
      <HabitProgress habit={habit} today={today} session={session} />
      <Separator className="my-6" />
      <HabitSettings habit={habit} session={session} />
    </>
  );
}

/** History section with a habit picker and isolated detail state per habit. */
export function HabitHistory({
  habits,
  today,
  session,
}: {
  habits: HabitSummary[];
  today: string;
  session: VerifiedSession;
}) {
  const id = useId();
  const [habitId, setHabitId] = useState("");
  const habit = habits.find((item) => item.id === habitId) ?? habits[0];
  if (!habit) return null;
  return (
    <Card role="region" aria-label="Habit history" className="reveal mt-10 lg:mt-14">
      <CardHeader className="gap-3 pt-6 sm:pt-7">
        <p className="eyebrow flex items-center gap-2.5 text-primary">
          <span aria-hidden="true" className="h-[3px] w-5 rounded-full bg-marigold" />
          Range &amp; corrections
        </p>
        <h2 className="font-display text-[2rem] leading-none">History</h2>
      </CardHeader>
      <CardContent className="pt-3">
        {/* Picker and range form share one row; the detail keeps its own state below. */}
        <div className="flex flex-wrap items-start gap-x-4 gap-y-5">
          <Field className="w-full sm:w-56">
            <FieldLabel htmlFor={id}>Habit</FieldLabel>
            <select
              id={id}
              className="field-select"
              value={habit.id}
              onChange={(event) => setHabitId(event.currentTarget.value)}
            >
              {habits.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                  {item.archivedDate ? " (archived)" : ""}
                </option>
              ))}
            </select>
          </Field>
          <div className="min-w-0 flex-1 basis-72">
            <HabitHistoryDetail key={habit.id} habit={habit} today={today} session={session} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
