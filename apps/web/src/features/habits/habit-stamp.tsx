import { Check, Minus } from "lucide-react";
import { cn } from "@repo/ui/lib/utils";
import type { EntryState } from "@/features/habits/habit-display";

/**
 * The stamp beside a habit day: an empty ring while nothing is recorded, an
 * inked ring for a recorded day that fell short, and a marigold stamp once
 * complete. Decorative: the status text beside it carries the same fact.
 */
export function EntryStamp({ state, className }: { state: EntryState; className?: string }) {
  return (
    <span
      data-slot="stamp"
      data-state={state}
      aria-hidden="true"
      className={cn("stamp", className)}
    >
      {state === "complete" ? (
        <Check className="size-4" strokeWidth={3} />
      ) : state === "incomplete" ? (
        <Minus className="size-4" strokeWidth={2.5} />
      ) : null}
    </span>
  );
}
