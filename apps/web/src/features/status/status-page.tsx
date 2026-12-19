import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/layout/page-header";
import { Spinner } from "@repo/ui/components/spinner";
import { healthQuery } from "@/features/status/health-query";

/** Public page showing the live API health read. */
export function StatusPage() {
  const health = useQuery(healthQuery);

  if (health.isPending) {
    return (
      <section className="flex flex-col gap-8">
        <PageHeader title="Service status" />
        <p role="status" className="flex items-center gap-3 text-muted-foreground">
          <Spinner aria-hidden="true" />
          Checking service status…
        </p>
      </section>
    );
  }

  if (health.isError) {
    return (
      <section
        role="alert"
        className="flex max-w-2xl flex-col gap-3 rounded-2xl border border-destructive/35 bg-destructive/5 p-6 sm:p-8"
      >
        <PageHeader title="Could not reach the API" eyebrow="Service status" />
        <p className="text-muted-foreground">
          {health.error instanceof Error ? health.error.message : "Failed to reach the API"}
        </p>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-8">
      <PageHeader title="Service status" eyebrow="/api/health" />
      <div className="grid max-w-3xl gap-8 rounded-2xl bg-card p-6 ring-1 ring-foreground/10 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:p-8">
        <div className="sm:border-r sm:pr-8">
          <p className="text-3xl font-semibold text-primary">{health.data.status}</p>
        </div>
        <dl className="flex flex-col">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3 sm:py-4">
            <dt className="text-sm text-muted-foreground">Service</dt>
            <dd className="text-sm">{health.data.service}</dd>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t border-border py-3 sm:py-4">
            <dt className="text-sm text-muted-foreground">Timestamp</dt>
            <dd className="text-sm break-all">{health.data.timestamp}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
