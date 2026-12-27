import { Link, useRouter } from "@tanstack/react-router";
import { useEffect, useId, useRef } from "react";
import { Button } from "@repo/ui/components/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@repo/ui/components/combobox";
import { tagSelectionLimit } from "@repo/schemas/tag";
import type { Tag } from "@repo/schemas/tag";
import type { useTagList } from "@/features/tags/tag-queries";
import { TagChip } from "@/features/tags/tag-assignment";
import type { TagPickerProps } from "@/features/tags/tag-picker";

const inlineLink = "h-auto px-0 align-baseline";
const manageTags = "text-primary underline-offset-4 hover:underline";

type Draft = { id: string; tag: Tag | undefined };

/**
 * Labeled, keyboard-operable selection of up to five catalog tags for one editor.
 * The host owns the draft: the picker reports each change and never saves. An
 * empty catalog points to Tags and a failed read offers retry, and neither
 * disables the host's other fields or its save action. An ID the catalog no
 * longer has stays visible as unavailable, spends no slot and is never matched
 * by name to a recreated tag.
 */
export default function TagPickerFields({
  list,
  value,
  onChange,
  disabled = false,
}: Omit<TagPickerProps, "session"> & { list: ReturnType<typeof useTagList> }) {
  const id = useId();
  // Inside the SPA the way to Tags stays client-side. Rendered without a router, a plain
  // link still reaches the page instead of the router's context lookup failing.
  const router = useRouter({ warn: false });
  const input = useRef<HTMLInputElement>(null);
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
    (buttons[Math.min(removed, buttons.length - 1)] ?? input.current)?.focus();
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
          <Combobox<Tag>
            items={remaining}
            value={null}
            itemToStringLabel={(tag) => tag.name}
            itemToStringValue={(tag) => tag.id}
            autoHighlight
            disabled={disabled || full || remaining.length === 0}
            onValueChange={(tag) => {
              if (tag && !full) onChange([...value, tag.id]);
            }}
          >
            <ComboboxInput
              ref={input}
              aria-label="Add a tag"
              aria-describedby={described.length ? described.join(" ") : undefined}
              placeholder={
                full ? "Tag limit reached" : remaining.length ? "Search tags" : "All tags selected"
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") event.preventDefault();
              }}
            />
            <ComboboxContent>
              <ComboboxEmpty>No matching tags.</ComboboxEmpty>
              <ComboboxList>
                {(tag: Tag) => (
                  <ComboboxItem key={tag.id} value={tag}>
                    {tag.name}
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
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
