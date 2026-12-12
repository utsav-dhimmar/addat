import type { HabitSummary, HistoryRange } from "@repo/schemas/habit";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { Field, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { Separator } from "@repo/ui/components/separator";
import { useId, useState } from "react";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { HistoryEntries } from "@/features/habits/habit-entry-editor";
import { habitSelectClass } from "@/features/habits/habit-forms";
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
      <Separator />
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
    <Card role="region" aria-label="Habit history">
      <CardHeader>
        <CardTitle>
          <h2>History</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor={id}>Habit</FieldLabel>
            <select
              id={id}
              className={habitSelectClass}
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
        </FieldGroup>
        <HabitHistoryDetail key={habit.id} habit={habit} today={today} session={session} />
      </CardContent>
    </Card>
  );
}
