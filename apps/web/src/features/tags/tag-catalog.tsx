import type { CreateTag, Tag } from "@repo/schemas/tag";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardHeader } from "@repo/ui/components/card";
import { Empty, EmptyHeader, EmptyTitle } from "@repo/ui/components/empty";
import { Spinner } from "@repo/ui/components/spinner";
import { useRef, useState } from "react";
import { TagRequestError } from "@/features/tags/tag-client";
import { TagEditor } from "@/features/tags/tag-editor";
import { useTagCatalog } from "@/features/tags/tag-queries";
import type { VerifiedSession } from "@/features/auth/auth.types";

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
      <p role="status" className="flex items-center gap-2">
        <Spinner />
        Loading tags…
      </p>
    );
  const accessDenied =
    list.error instanceof TagRequestError &&
    (list.error.status === 401 || list.error.status === 403);
  if (list.isError && (!list.data || accessDenied)) {
    return (
      <div className="flex flex-col items-start gap-3">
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
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <section aria-labelledby="tag-editor-title">
        <Card>
          <CardHeader>
            <h2 id="tag-editor-title" ref={editorHeading} tabIndex={-1} className="font-medium">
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
            <AlertDescription>Could not refresh your tags.</AlertDescription>
            <Button variant="outline" size="sm" onClick={retry}>
              Retry
            </Button>
          </Alert>
        ) : null}
        {tags.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>You have no tags yet.</EmptyTitle>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul
            aria-label="Your tags"
            className="divide-y divide-border rounded-xl border bg-card text-card-foreground"
          >
            {tags.map((tag) => (
              <li
                key={tag.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="size-4 shrink-0 rounded-full border"
                    style={{ backgroundColor: tag.color }}
                  />
                  <span className="break-all font-medium">{tag.name}</span>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">
                    {tag.color}
                  </span>
                </div>
                <div className="flex gap-2">
                  <Button
                    aria-label={`Edit ${tag.name}`}
                    size="sm"
                    variant="outline"
                    disabled={mutation.isPending}
                    onClick={() => setEditor(tag)}
                  >
                    Edit
                  </Button>
                  <Button
                    aria-label={`Delete ${tag.name}`}
                    size="sm"
                    variant="outline"
                    disabled={mutation.isPending}
                    onClick={(event) => openDelete(tag, event.currentTarget)}
                  >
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
              variant="destructive"
              disabled={mutation.isPending}
              onClick={() => void confirmDelete()}
            >
              {mutation.isPending ? <Spinner data-icon="inline-start" /> : null}
              Delete tag
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
