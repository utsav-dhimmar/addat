import type { z } from "@hono/zod-openapi";
import type {
  ChangeHabit,
  CreateHabit,
  HabitSummary,
  HistoryRange,
  SavedHabitEntry,
  SaveHabitEntry,
} from "@repo/schemas/habit";
import type { habitDefinitionSchema } from "./habit-storage.schemas";

/** A habit definition as stored and validated, before it is summarized for the API. */
export type HabitDefinition = z.infer<typeof habitDefinitionSchema>;

/** Supplies the owner's current calendar date. A repository operation reads it once per attempt. */
export type OwnerDate = () => string;

/** Result of listing an owner's habits on one date. */
export interface HabitList {
  /** Every habit, archived ones included, ordered by name then ID. */
  habits: HabitSummary[];
  /** Entries recorded on the listed date, for active habits only. */
  todayEntries: SavedHabitEntry[];
}

/**
 * Storage for one owner's habits. The owner is fixed when the repository is created.
 * Expected failures raise `HabitRepositoryError`; storage and decoding errors propagate unchanged.
 */
export interface HabitRepository {
  /** Lists habits with the entries recorded on `today`. */
  list(today: string): Promise<HabitList>;
  /** Creates a habit whose tracking starts on the owner's current date. */
  create(input: CreateHabit, today: OwnerDate): Promise<HabitSummary>;
  /** Records or replaces the entry for `date`. */
  save(id: string, date: string, input: SaveHabitEntry, today: OwnerDate): Promise<SavedHabitEntry>;
  /** Returns the saved entries in the inclusive range, oldest first. */
  history(id: string, range: HistoryRange): Promise<SavedHabitEntry[]>;
  /** Deletes the entry for `date`, whether or not one exists. */
  clear(id: string, date: string, today: OwnerDate): Promise<void>;
  /**
   * Archives the habit, schedules a new quantity target from the owner's next date,
   * or replaces the whole tag set. Archiving and target edits keep the assignment.
   * @throws {HabitRepositoryError} `staleTags` when `tagRevision` is older than the stored one.
   */
  change(id: string, change: ChangeHabit, today: OwnerDate): Promise<HabitSummary>;
}
