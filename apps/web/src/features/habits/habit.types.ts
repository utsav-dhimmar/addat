import type { ChangeHabit, CreateHabit, SaveHabitEntry } from "@repo/schemas/habit";

/** Validated inputs for one habit write, discriminated by operation. */
export type HabitMutation =
  | { action: "create"; habit: CreateHabit }
  | { action: "save"; id: string; date: string; entry: SaveHabitEntry }
  | { action: "clear"; id: string; date: string }
  | { action: "change"; id: string; change: ChangeHabit };
