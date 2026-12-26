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
import { EditorDialog, supportsModalDialog } from "@repo/ui/components/editor-dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Spinner } from "@repo/ui/components/spinner";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { TagRequestError } from "@/features/tags/tag-client";
import { TagEditor } from "@/features/tags/tag-editor";
import { useTagCatalog } from "@/features/tags/tag-queries";

/** Placeholder shown only while the catalog's first read is in flight. */
function CatalogSkeleton() {
  return (
    <div className="grid min-w-0 gap-5">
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
  const [creating, setCreating] = useState(false);
  const [editor, setEditor] = useState<Tag>();
  const [deleting, setDeleting] = useState<Tag>();
  const deleteTrigger = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const editorHeading = useRef<HTMLHeadingElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);

  function closeEditor() {
    setEditor(undefined);
    setCreating(false);
  }

  async function save(value: CreateTag) {
    await mutation.mutateAsync(
      editor ? { method: "PATCH", id: editor.id, value } : { method: "POST", value },
    );
    closeEditor();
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
      <div className="col-span-full flex flex-col gap-6">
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
      <div className="col-span-full flex flex-col items-start gap-4">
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
    <>
      {supportsModalDialog() && (
        <Button
          type="button"
          ref={createButton}
          aria-haspopup="dialog"
          onClick={() => setCreating(true)}
        >
          <Plus aria-hidden="true" />
          New tag
        </Button>
      )}
      <div className="col-span-full grid min-w-0 gap-4">
        {(!supportsModalDialog() || editor || creating) && (
          <EditorDialog
            title={editor ? `Edit ${editor.name}` : "New tag"}
            titleId="tag-editor-title"
            busy={mutation.isPending}
            dismiss={closeEditor}
            fallbackHeading={editorHeading}
          >
            <TagEditor tag={editor} save={save} cancel={closeEditor} />
          </EditorDialog>
        )}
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
          <ul aria-label="Your tags" className="ledger border-y">
            {tags.map((tag) => (
              <li key={tag.id} className="flex items-center gap-3 py-3 sm:gap-4">
                <span
                  aria-hidden="true"
                  className="size-7 shrink-0 rounded-lg ring-1 ring-ink/15"
                  style={{ backgroundColor: tag.color }}
                />
                <div className="min-w-0 flex-1 sm:grid sm:grid-cols-2 sm:items-center">
                  <p className="font-semibold wrap-anywhere">{tag.name}</p>
                  <p className="text-sm text-muted-foreground">{tag.color}</p>
                </div>
                <div className="flex gap-1">
                  <Button
                    aria-label={`Edit ${tag.name}`}
                    size="sm"
                    variant="outline"
                    disabled={mutation.isPending}
                    onClick={() => setEditor(tag)}
                  >
                    <Pencil data-icon="inline-start" aria-hidden="true" />
                    <span className="hidden sm:inline">Edit</span>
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
                    <span className="hidden sm:inline">Delete</span>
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
            deleteTrigger.current?.isConnected
              ? deleteTrigger.current
              : (createButton.current ?? editorHeading.current)
          }
        >
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive">
              <Trash2 aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle className="wrap-anywhere">Delete {deleting?.name}?</AlertDialogTitle>
            {/* The warning names every place the label is used, so the owner knows items are kept. */}
            <AlertDialogDescription>
              This removes {deleting?.name} from your catalog and its label from every item in
              Habits and Planner, including archived and completed items. The items themselves are
              kept.
            </AlertDialogDescription>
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
    </>
  );
}
