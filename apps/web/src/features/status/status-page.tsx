import { PageHeader } from "@/layout/page-header";
import { useQuery } from "@tanstack/react-query";
import { Activity, AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { healthQuery } from "@/features/status/health-query";

/** Public page showing the live API health read. */
export function StatusPage() {
  const health = useQuery(healthQuery);

  if (health.isPending) {
    return (
      <section className="space-y-4">
        <PageHeader title="Service status" />
        <div className="flex items-center gap-3 text-muted-foreground" role="status">
          <Loader2 className="size-5 animate-spin" aria-hidden="true" />
          <p>Checking service status…</p>
        </div>
      </section>
    );
  }

  if (health.isError) {
    return (
      <section
        className="flex items-start gap-3 rounded-lg border max-w-2xl border-destructive p-4 text-destructive"
        role="alert"
      >
        <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div>
          <PageHeader title="Could not reach the API" />
          <p className="text-sm">
            {health.error instanceof Error ? health.error.message : "Failed to reach the API"}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-2xl space-y-5">
      <PageHeader title="Service status" />
      <dl className="space-y-3 rounded-lg border border-border bg-card p-4">
        <div className="flex flex-wrap items-center gap-3">
          <dt className="font-medium text-muted-foreground">Status</dt>
          <dd className="inline-flex items-center gap-2 font-semibold text-primary">
            <CheckCircle2 className="size-5" aria-hidden="true" />
            {health.data.status}
          </dd>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <dt className="font-medium text-muted-foreground">Service</dt>
          <dd className="inline-flex items-center gap-2">
            <Activity className="size-4 text-muted-foreground" aria-hidden="true" />
            {health.data.service}
          </dd>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <dt className="font-medium text-muted-foreground">Timestamp</dt>
          <dd>{health.data.timestamp}</dd>
        </div>
      </dl>
    </section>
  );
}
