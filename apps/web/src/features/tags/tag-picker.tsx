import { lazy } from "react";
import type { VerifiedSession } from "@/features/auth/auth.types";
import { useTagList } from "@/features/tags/tag-queries";
import { DeferredPanel } from "@/shared/deferred-panel";

export type TagPickerProps = {
  session: VerifiedSession;
  /** The host draft's selection, including any IDs that are unavailable for review. */
  value: readonly string[];
  /** Called with the complete next selection after each change. */
  onChange: (tagIds: string[]) => void;
  disabled?: boolean;
};

const TagPickerFields = lazy(() => import("@/features/tags/tag-picker-fields"));

/** Observes the session catalog while the editor loads its assignment controls. */
export function TagPicker({ session, ...props }: TagPickerProps) {
  const catalog = useTagList(session);
  return (
    <DeferredPanel pending="Loading tag picker…" failed="Could not load the tag picker.">
      <TagPickerFields {...props} list={catalog} />
    </DeferredPanel>
  );
}
