import { PageHeader } from "@/layout/page-header";

import { useVerifiedSession } from "@/features/auth/access-gate";
import { TagCatalog } from "@/features/tags/tag-catalog";

/** Route page for the protected tag catalog. */
export function TagsPage() {
  return (
    <section className="flex flex-col gap-8">
      <PageHeader title="Tags" eyebrow="Catalog" />
      <TagCatalog session={useVerifiedSession()} />
    </section>
  );
}
