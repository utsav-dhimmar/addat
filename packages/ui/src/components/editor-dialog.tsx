import {
  createContext,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import { X } from "lucide-react";
import { Button } from "@repo/ui/components/button";

export const EditorDialogContext = createContext<RefObject<HTMLDialogElement | null> | null>(null);

/** Older WebViews can still use the original form in the page flow. */
export function supportsModalDialog() {
  return (
    typeof HTMLDialogElement !== "undefined" &&
    typeof HTMLDialogElement.prototype.showModal === "function"
  );
}

type EditorDialogProps = {
  title: string;
  fallbackHeading?: Ref<HTMLHeadingElement>;
  titleId: string;
  busy: boolean;
  dismiss: () => void;
  children: ReactNode;
};

/** Mount with the draft. The browser owns focus containment and restoration. */
export function EditorDialog({
  title,
  titleId,
  fallbackHeading,
  busy,
  dismiss,
  children,
}: EditorDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.showModal();
    element
      .querySelector<HTMLElement>(
        "input:enabled:not([type='hidden'], [aria-hidden='true']), textarea:enabled, [data-slot='select-trigger']:enabled",
      )
      ?.focus();
    return () => element.close();
  }, []);
  if (!supportsModalDialog()) {
    return (
      <section aria-labelledby={titleId} className="col-span-full grid min-w-0 gap-4 border-b pb-6">
        <h2 id={titleId} ref={fallbackHeading} tabIndex={-1}>
          {title}
        </h2>
        {children}
      </section>
    );
  }
  return (
    <dialog
      ref={ref}
      className="editor"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) dismiss();
      }}
      onClick={(event) => {
        if (busy || event.target !== event.currentTarget) return;
        const { left, top, right, bottom } = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < left ||
          event.clientX > right ||
          event.clientY < top ||
          event.clientY > bottom
        )
          dismiss();
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={titleId} className="wrap-anywhere">
          {title}
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close"
          disabled={busy}
          onClick={dismiss}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      <EditorDialogContext value={ref}>{children}</EditorDialogContext>
    </dialog>
  );
}
