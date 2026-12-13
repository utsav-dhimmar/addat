import { PageHeader } from "@/layout/page-header";
import { useVerifiedSession } from "@/features/auth/access-gate";
import { HabitBoard } from "@/features/habits/habit-board";

/** Route page for the protected habit tracker. */
export function HabitsPage() {
  return (
    <section className="flex flex-col gap-8">
      <PageHeader title="Habits" eyebrow="Daily ledger" />
      <HabitBoard session={useVerifiedSession()} />
    </section>
  );
}
