import { Activity, Info } from "lucide-react";
import { Link } from "@tanstack/react-router";

export function HomePage() {
  return (
    <section className="space-y-4">
      <h1 className="text-3xl font-bold tracking-tight">Addat</h1>
      <p className="text-slate-600">
        A single-user yearly habit tracker with weekly and yearly planning. This is the application
        scaffold: routes, API wiring, and tooling are live; features arrive in upcoming changes.
      </p>
      <div className="flex gap-3">
        <Link
          to="/status"
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700"
        >
          <Activity className="size-4" aria-hidden="true" />
          View service status
        </Link>
        <Link
          to="/about"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium text-slate-700 hover:bg-slate-100"
        >
          <Info className="size-4" aria-hidden="true" />
          About this app
        </Link>
      </div>
    </section>
  );
}
