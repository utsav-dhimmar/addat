import { PageHeader } from "@/layout/page-header";

import { useVerifiedSession } from "@/features/auth/access-gate";
import { TagCatalog } from "@/features/tags/tag-catalog";

/** Route page for the protected tag catalog. */
export function TagsPage() {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-y-5">
      <PageHeader title="Tags" />
      <TagCatalog session={useVerifiedSession()} />
    </section>
  );
}
