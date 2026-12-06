import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import { usePlannerAuth } from "../auth/use-planner-auth";
import { HabitBoard } from "../habits/habit-board";

export function HabitsPage() {
  const { view, busy, handleSignIn, handleSignOut } = usePlannerAuth();

  return (
    <section className="flex flex-col gap-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="font-serif text-4xl tracking-tight">Habits</h1>
        {view.state === "authorized" || view.state === "denied" ? (
          <Button variant="outline" disabled={busy} onClick={handleSignOut}>
            Sign out
          </Button>
        ) : null}
      </header>
      {view.state === "authorized" ? <HabitBoard key={view.key[2]} session={view} /> : null}
      {view.state === "loading" ? (
        <p role="status" className="flex items-center gap-2">
          <Spinner /> Checking your session…
        </p>
      ) : null}
      {view.state === "denied" ? (
        <Alert role="alert" variant="destructive">
          <AlertDescription>This Google account does not have access.</AlertDescription>
        </Alert>
      ) : null}
      {view.state === "signed-out" || view.state === "error" ? (
        <div className="flex flex-col items-start gap-3">
          {view.message ? (
            <Alert role="alert" variant="destructive">
              <AlertDescription>{view.message}</AlertDescription>
            </Alert>
          ) : null}
          <Button disabled={busy} onClick={handleSignIn}>
            Sign in with Google
          </Button>
        </div>
      ) : null}
    </section>
  );
}
