import { useEffect, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { healthResponseSchema } from "@repo/schemas/health-response";
import type { HealthResponse } from "@repo/schemas/health-response";

type StatusState =
  | { phase: "loading" }
  | { phase: "success"; data: HealthResponse }
  | { phase: "error"; message: string };

export function StatusPage() {
  const [state, setState] = useState<StatusState>({ phase: "loading" });

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/health", { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`API responded with HTTP ${res.status}`);
        }
        const body: unknown = await res.json();
        const parsed = healthResponseSchema.safeParse(body);
        if (!parsed.success) {
          throw new Error("API returned an unexpected payload");
        }
        setState({ phase: "success", data: parsed.data });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setState({
          phase: "error",
          message: error instanceof Error ? error.message : "Failed to reach the API",
        });
      });

    return () => controller.abort();
  }, []);

  if (state.phase === "loading") {
    return (
      <section className="flex items-center gap-3 text-slate-600">
        <Loader2 className="size-5 animate-spin" aria-hidden="true" />
        <p>Checking service status…</p>
      </section>
    );
  }

  if (state.phase === "error") {
    return (
      <section
        className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-red-800"
        role="alert"
      >
        <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div>
          <h1 className="text-lg font-semibold">Could not reach the API</h1>
          <p className="text-sm">{state.message}</p>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <h1 className="text-3xl font-bold tracking-tight">Service status</h1>
      <dl className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-3">
          <dt className="font-medium text-slate-500">Status</dt>
          <dd className="inline-flex items-center gap-2 font-semibold text-emerald-700">
            <CheckCircle2 className="size-5" aria-hidden="true" />
            {state.data.status}
          </dd>
        </div>
        <div className="flex items-center gap-3">
          <dt className="font-medium text-slate-500">Service</dt>
          <dd className="inline-flex items-center gap-2">
            <Activity className="size-4 text-slate-400" aria-hidden="true" />
            {state.data.service}
          </dd>
        </div>
        <div className="flex items-center gap-3">
          <dt className="font-medium text-slate-500">Timestamp</dt>
          <dd>{state.data.timestamp}</dd>
        </div>
      </dl>
    </section>
  );
}
