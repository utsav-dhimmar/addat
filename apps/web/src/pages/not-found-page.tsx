import { Compass } from "lucide-react";
import { Link } from "@tanstack/react-router";

export function NotFoundPage() {
  return (
    <section className="space-y-4">
      <Compass className="size-10 text-slate-400" aria-hidden="true" />
      <h1 className="text-3xl font-bold tracking-tight">Page not found</h1>
      <p className="text-slate-600">The page you are looking for does not exist.</p>
      <Link
        to="/"
        className="inline-block rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700"
      >
        Back to home
      </Link>
    </section>
  );
}
