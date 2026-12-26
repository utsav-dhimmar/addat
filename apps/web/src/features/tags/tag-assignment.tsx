import { Link, useRouter } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { Button } from "@repo/ui/components/button";
import { cn } from "@repo/ui/lib/utils";
import { tagSelectionLimit } from "@repo/schemas/tag";
import type { Tag } from "@repo/schemas/tag";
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

/** The text link that points an empty catalog at the Tags page. */
const manageTags = "text-primary underline-offset-4 hover:underline";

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
function TagChip({ name, color, remove, onRemove, removeRef }: TagChipProps) {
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

type TagPickerProps = {
  session: VerifiedSession;
  /** The host draft's selection. An ID missing from the catalog stays here for review until removed. */
  value: readonly string[];
  /** Called with the complete next selection whenever the owner adds or removes a tag. */
  onChange: (tagIds: string[]) => void;
  disabled?: boolean;
};

type Draft = { id: string; tag: Tag | undefined };

/**
 * Labeled, keyboard-operable selection of up to five catalog tags for one editor.
 * The host owns the draft: the picker reports each change and never saves. An
 * empty catalog points to Tags and a failed read offers retry, and neither
 * disables the host's other fields or its save action. An ID the catalog no
 * longer has stays visible as unavailable, spends no slot and is never matched
 * by name to a recreated tag.
 */
export function TagPicker({ session, value, onChange, disabled = false }: TagPickerProps) {
  const id = useId();
  // Inside the SPA the way to Tags stays client-side. Rendered without a router, a plain
  // link still reaches the page instead of the router's context lookup failing.
  const router = useRouter({ warn: false });
  const list = useTagList(session);
  const select = useRef<HTMLSelectElement>(null);
  const removes = useRef<(HTMLButtonElement | null)[]>([]);
  // A removed chip unmounts its own button, so the next render moves focus on.
  const restoreFocus = useRef<number | null>(null);
  const selected = list.tags.filter((tag) => value.includes(tag.id));
  const drafts: Draft[] = [
    ...selected.map((tag) => ({ id: tag.id, tag })),
    ...value
      .filter((tagId) => !list.tags.some((tag) => tag.id === tagId))
      .map((tagId) => ({ id: tagId, tag: undefined })),
  ];
  const remaining = list.tags.filter((tag) => !value.includes(tag.id));
  const full = selected.length >= tagSelectionLimit;
  const unavailable = drafts.length - selected.length;

  useEffect(() => {
    const removed = restoreFocus.current;
    if (removed === null) return;
    restoreFocus.current = null;
    const buttons = removes.current.filter((button) => button !== null);
    (buttons[Math.min(removed, buttons.length - 1)] ?? select.current)?.focus();
  });

  const described = [full && `${id}-limit`, unavailable > 0 && `${id}-unavailable`].filter(
    (note): note is string => typeof note === "string",
  );

  return (
    <fieldset disabled={disabled} className="flex min-w-0 flex-col gap-2">
      <legend className="text-sm font-medium">Tags</legend>
      {list.loaded && drafts.length > 0 ? (
        <ul aria-label="Selected tags" className="flex min-w-0 flex-wrap gap-1.5">
          {drafts.map((draft, index) => (
            <TagChip
              key={draft.id}
              name={draft.tag?.name ?? "Unavailable tag"}
              {...(draft.tag ? { color: draft.tag.color } : {})}
              remove={`Remove ${draft.tag?.name ?? "unavailable tag"}`}
              onRemove={() => {
                restoreFocus.current = index;
                onChange(value.filter((tagId) => tagId !== draft.id));
              }}
              removeRef={(element) => {
                removes.current[index] = element;
              }}
            />
          ))}
        </ul>
      ) : null}
      {!list.loaded ? (
        list.pending ? (
          <p role="status" className="text-sm text-muted-foreground">
            Loading tags…
          </p>
        ) : (
          <p role="alert" className="text-sm text-destructive">
            Could not load your tags.{" "}
            <Button variant="link" size="sm" className={inlineLink} onClick={list.retry}>
              Retry
            </Button>
          </p>
        )
      ) : list.tags.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          You have no tags yet.{" "}
          {router ? (
            <Link to="/tags" className={manageTags}>
              Manage tags
            </Link>
          ) : (
            <a href="/tags" className={manageTags}>
              Manage tags
            </a>
          )}
        </p>
      ) : (
        <div className="flex min-w-0 flex-col gap-2">
          <select
            ref={select}
            aria-label="Add a tag"
            className="field-select"
            value=""
            disabled={full || remaining.length === 0}
            aria-describedby={described.length ? described.join(" ") : undefined}
            onChange={(event) => {
              const tagId = event.currentTarget.value;
              if (tagId && !full) onChange([...value, tagId]);
            }}
          >
            <option value="" disabled>
              {full ? "Tag limit reached" : remaining.length ? "Choose a tag" : "All tags selected"}
            </option>
            {remaining.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </select>
          {full ? (
            <p id={`${id}-limit`} role="status" className="text-sm text-muted-foreground">
              You can choose up to {tagSelectionLimit} tags. Remove one to add another.
            </p>
          ) : null}
        </div>
      )}
      {list.loaded && unavailable > 0 ? (
        <p id={`${id}-unavailable`} role="status" className="text-sm text-muted-foreground">
          {unavailable === 1
            ? "1 selected tag is no longer in your catalog. Review it before saving."
            : `${unavailable} selected tags are no longer in your catalog. Review them before saving.`}
        </p>
      ) : null}
      {list.loaded && list.failed ? (
        <p role="alert" className="text-sm text-muted-foreground">
          Could not refresh your tags.{" "}
          <Button variant="link" size="sm" className={inlineLink} onClick={list.retry}>
            Retry
          </Button>
        </p>
      ) : null}
    </fieldset>
  );
}
