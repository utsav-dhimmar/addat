import type { HistoryRange, HabitSummary } from "@repo/schemas/habit";
import { Field, FieldLabel } from "@repo/ui/components/field";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@repo/ui/components/combobox";
import { Separator } from "@repo/ui/components/separator";
import { useId, useState } from "react";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { HistoryEntries } from "@/features/habits/habit-entry-editor";
import { HabitProgress } from "@/features/habits/habit-progress";
import { HistoryRangeSelection } from "@/features/habits/habit-range";
import { HabitSettings } from "@/features/habits/habit-settings";

function habitLabel(habit: HabitSummary) {
  return habit.archivedDate ? `${habit.name} (archived)` : habit.name;
}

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
      <div className="col-span-full min-w-0">
        {range ? <HistoryEntries habit={habit} range={range} session={session} /> : null}
        <Separator className="my-6" />
        <HabitProgress habit={habit} today={today} session={session} />
        <Separator className="my-6" />
        <HabitSettings habit={habit} session={session} />
      </div>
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
    <section role="region" aria-label="Habit history" className="mt-3">
      <div className="mb-5 flex flex-wrap items-baseline gap-x-4">
        <h2>History</h2>
        <span className="text-sm text-muted-foreground">Range &amp; corrections</span>
      </div>
      {/* Picker and range form share one row; the detail keeps its own state below. */}
      <div className="grid min-w-0 items-start gap-x-3 gap-y-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Field className="min-w-0">
          <FieldLabel htmlFor={id}>Habit</FieldLabel>
          <Combobox
            items={habits}
            value={habit}
            itemToStringLabel={habitLabel}
            itemToStringValue={(item) => item.id}
            autoHighlight
            onValueChange={(next) => {
              if (next) setHabitId(next.id);
            }}
          >
            <ComboboxTrigger id={id}>{habitLabel(habit)}</ComboboxTrigger>
            <ComboboxContent>
              <div className="shrink-0 p-1">
                <ComboboxInput
                  aria-label="Search habits"
                  placeholder="Search habits"
                  showTrigger={false}
                />
              </div>
              <ComboboxEmpty>No matching habits.</ComboboxEmpty>
              <ComboboxList>
                {(item: HabitSummary) => (
                  <ComboboxItem key={item.id} value={item}>
                    {habitLabel(item)}
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
        </Field>
        <HabitHistoryDetail key={habit.id} habit={habit} today={today} session={session} />
      </div>
    </section>
  );
}
