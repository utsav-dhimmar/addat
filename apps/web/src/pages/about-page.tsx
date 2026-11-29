export function AboutPage() {
  return (
    <section className="space-y-4">
      <h1 className="text-3xl font-bold tracking-tight">About</h1>
      <p className="text-slate-600">
        Addat is a secure, single-user yearly habit tracker and weekly/yearly planner. Daily boolean
        and quantifiable habits, streaks, a yearly heatmap, milestones, weekly focus, and custom
        tags are delivered incrementally on top of this scaffold.
      </p>
      <p className="text-slate-600">
        The frontend is a React single-page application served together with the API by one
        Cloudflare Worker. Specifications live in <code>openspec/</code>.
      </p>
    </section>
  );
}
