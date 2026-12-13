import type { CreateTag, Tag } from "@repo/schemas/tag";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardHeader } from "@repo/ui/components/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Spinner } from "@repo/ui/components/spinner";
import { Pencil, Tags, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { stagger } from "@/layout/motion";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { TagRequestError } from "@/features/tags/tag-client";
import { TagEditor } from "@/features/tags/tag-editor";
import { useTagCatalog } from "@/features/tags/tag-queries";

/** Placeholder shown only while the catalog's first read is in flight. */
function CatalogSkeleton() {
  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-10">
      <Skeleton aria-hidden="true" className="h-80 rounded-xl" />
      <div aria-hidden="true" className="flex flex-col gap-3">
        <Skeleton className="h-[4.5rem] rounded-xl" />
        <Skeleton className="h-[4.5rem] rounded-xl" />
        <Skeleton className="h-[4.5rem] rounded-xl" />
      </div>
    </div>
  );
}

/** Presents the verified owner's catalog and coordinates edit and delete selections. */
export function TagCatalog({ session }: { session: VerifiedSession }) {
  const { list, mutation, retry } = useTagCatalog(session);
  const [editor, setEditor] = useState<Tag>();
  const [deleting, setDeleting] = useState<Tag>();
  const deleteTrigger = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const editorHeading = useRef<HTMLHeadingElement>(null);

  async function save(value: CreateTag) {
    await mutation.mutateAsync(
      editor ? { method: "PATCH", id: editor.id, value } : { method: "POST", value },
    );
    setEditor(undefined);
  }

  function openDelete(tag: Tag, trigger: HTMLButtonElement) {
    mutation.reset();
    deleteTrigger.current = trigger;
    setDeleting(tag);
  }

  async function confirmDelete() {
    if (!deleting || mutation.isPending) return;
    try {
      await mutation.mutateAsync({ method: "DELETE", id: deleting.id });
      if (editor?.id === deleting.id) setEditor(undefined);
      setDeleting(undefined);
    } catch {
      // The mutation error remains visible in the dialog with the original selection.
    }
  }

  if (list.isPending)
    return (
      <div className="flex flex-col gap-6">
        <p role="status" className="flex items-center gap-2 text-muted-foreground">
          <Spinner aria-hidden="true" />
          Loading tags…
        </p>
        <CatalogSkeleton />
      </div>
    );
  const accessDenied =
    list.error instanceof TagRequestError &&
    (list.error.status === 401 || list.error.status === 403);
  if (list.isError && (!list.data || accessDenied)) {
    return (
      <div className="reveal flex flex-col items-start gap-4">
        <Alert role="alert" variant="destructive">
          <AlertDescription>
            {accessDenied ? list.error.message : "Could not load your tags."}
          </AlertDescription>
        </Alert>
        <Button onClick={retry}>Retry</Button>
      </div>
    );
  }

  const tags = list.data ?? [];
  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-10">
      <section aria-labelledby="tag-editor-title" className="reveal lg:sticky lg:top-8">
        <Card>
          <CardHeader className="gap-2">
            <p className="eyebrow text-primary">
              {editor ? "Amend an entry" : "Add to the catalog"}
            </p>
            <h2
              id="tag-editor-title"
              ref={editorHeading}
              tabIndex={-1}
              className="rounded-lg font-display text-2xl leading-none"
            >
              {editor ? `Edit ${editor.name}` : "New tag"}
            </h2>
          </CardHeader>
          <CardContent>
            <TagEditor tag={editor} save={save} cancel={() => setEditor(undefined)} />
          </CardContent>
        </Card>
      </section>
      <div className="grid min-w-0 gap-4">
        {list.isError ? (
          <Alert role="alert" variant="destructive">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
              Could not refresh your tags.
              <Button variant="outline" size="sm" onClick={retry}>
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
        {tags.length === 0 ? (
          <Empty className="rounded-2xl border border-dashed border-ink/25 bg-card py-12">
            <EmptyHeader>
              <EmptyMedia
                variant="icon"
                className="size-12 rounded-full bg-neel text-primary [&_svg:not([class*='size-'])]:size-5"
              >
                <Tags aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle className="text-xl">You have no tags yet.</EmptyTitle>
              <EmptyDescription>
                Name a tag and give it a colour to start your catalog.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul
            aria-label="Your tags"
            className="ledger rounded-2xl bg-card px-4 ring-1 ring-foreground/10 sm:px-5"
          >
            {tags.map((tag, index) => (
              <li
                key={tag.id}
                className="reveal flex flex-wrap items-center gap-x-4 gap-y-3 py-4"
                style={stagger(Math.min(index, 6) + 1)}
              >
                <span
                  aria-hidden="true"
                  className="size-10 shrink-0 rounded-xl ring-1 ring-ink/15"
                  style={{ backgroundColor: tag.color }}
                />
                <div className="min-w-0 flex-1 basis-40">
                  <p className="truncate font-semibold">{tag.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">{tag.color}</p>
                </div>
                <div className="flex gap-2">
                  <Button
                    aria-label={`Edit ${tag.name}`}
                    size="sm"
                    variant="outline"
                    disabled={mutation.isPending}
                    onClick={() => setEditor(tag)}
                  >
                    <Pencil data-icon="inline-start" aria-hidden="true" />
                    Edit
                  </Button>
                  <Button
                    aria-label={`Delete ${tag.name}`}
                    size="sm"
                    variant="ghost"
                    className="hover:bg-destructive/10 hover:text-destructive"
                    disabled={mutation.isPending}
                    onClick={(event) => openDelete(tag, event.currentTarget)}
                  >
                    <Trash2 data-icon="inline-start" aria-hidden="true" />
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <AlertDialog
        open={deleting !== undefined}
        onOpenChange={(open) => {
          if (!open && !mutation.isPending) setDeleting(undefined);
        }}
      >
        <AlertDialogContent
          initialFocus={cancelButton}
          finalFocus={() =>
            deleteTrigger.current?.isConnected ? deleteTrigger.current : editorHeading.current
          }
        >
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive">
              <Trash2 aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle className="wrap-anywhere">Delete {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>This removes the tag from your catalog.</AlertDialogDescription>
          </AlertDialogHeader>
          {mutation.isError ? (
            <Alert role="alert" variant="destructive">
              <AlertDescription>{mutation.error.message}</AlertDescription>
            </Alert>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel ref={cancelButton} disabled={mutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <Button
              className="bg-destructive hover:bg-destructive/90"
              disabled={mutation.isPending}
              onClick={() => void confirmDelete()}
            >
              {mutation.isPending ? <Spinner data-icon="inline-start" aria-hidden="true" /> : null}
              Delete tag
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
