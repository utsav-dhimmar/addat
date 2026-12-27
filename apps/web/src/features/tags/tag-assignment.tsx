import { X } from "lucide-react";
import { Button } from "@repo/ui/components/button";
import { cn } from "@repo/ui/lib/utils";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { useTagList } from "@/features/tags/tag-queries";

/**
 * True for the rejection that says a submitted tag is missing from the owner's
 * catalog. It reads the status and field rather than the message or the error's
 * class, so every feature's own error type is recognized.
 */
export function isTagAssignmentError(error: unknown) {
  return (
    error instanceof Error &&
    "status" in error &&
    error.status === 400 &&
    "field" in error &&
    error.field === "tagIds"
  );
}

/** Inline link that completes a sentence, so it keeps the sentence's own line height. */
const inlineLink = "h-auto px-0 align-baseline";

/** A swatch carries the tag color and is decorative: the name stays in the page's readable text color. */
function Swatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden="true"
      className="size-2.5 shrink-0 rounded-full ring-1 ring-ink/15"
      style={{ backgroundColor: color }}
    />
  );
}

type TagChipProps = {
  name: string;
  color?: string;
  /** Accessible name of a remove button. Without it the chip is a label only. */
  remove?: string;
  onRemove?: () => void;
  removeRef?: (element: HTMLButtonElement | null) => void;
};

/** One wrapping tag name. `max-w-full` and `wrap-anywhere` keep a long name inside a narrow screen. */
export function TagChip({ name, color, remove, onRemove, removeRef }: TagChipProps) {
  return (
    <li className="flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-border bg-card py-0.5 pr-1 pl-2.5 text-xs font-medium">
      {color ? <Swatch color={color} /> : null}
      <span className="min-w-0 wrap-anywhere">{name}</span>
      {remove ? (
        <Button
          ref={removeRef}
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={remove}
          className="-my-px rounded-full text-muted-foreground hover:text-foreground"
          onClick={onRemove}
        >
          <X aria-hidden="true" />
        </Button>
      ) : null}
    </li>
  );
}

type TagLabelsProps = {
  session: VerifiedSession;
  /** Resolved tag IDs of one confirmed item. IDs missing from the catalog are not shown. */
  tagIds: readonly string[];
  className?: string;
};

/**
 * Shows an item's tags by their current catalog name and color, in catalog order.
 * Names come from the session's catalog read, so a rename, recolor or confirmed
 * deletion shows here without refetching the item. While no catalog has been
 * confirmed, nothing is labelled: an unloaded catalog is never shown as "untagged".
 * An item without tags reads nothing at all.
 */
export function TagLabels({ session, tagIds, className }: TagLabelsProps) {
  const list = useTagList(session, tagIds.length > 0);
  if (!tagIds.length) return null;
  if (!list.loaded) {
    if (list.pending) return null;
    return (
      <p className="text-xs text-muted-foreground">
        Could not load tags.{" "}
        <Button variant="link" size="sm" className={inlineLink} onClick={list.retry}>
          Retry
        </Button>
      </p>
    );
  }
  const assigned = list.tags.filter((tag) => tagIds.includes(tag.id));
  if (!assigned.length) return null;
  return (
    <ul aria-label="Tags" className={cn("flex min-w-0 flex-wrap gap-1.5", className)}>
      {assigned.map((tag) => (
        <TagChip key={tag.id} name={tag.name} color={tag.color} />
      ))}
    </ul>
  );
}
