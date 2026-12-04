import { Tags } from "lucide-react";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import { usePlannerAuth } from "../auth/use-planner-auth";
import { TagCatalog } from "../tags/tag-catalog";

/** Resolves the owner session before mounting the session-scoped tag catalog. */
export function TagsPage() {
  const { view, busy, handleSignIn, handleSignOut } = usePlannerAuth();
  return (
    <section className="flex flex-col gap-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="flex items-center gap-3 font-serif text-4xl tracking-tight">
          <Tags aria-hidden="true" className="text-muted-foreground" />
          Tags
        </h1>
        {view.state === "authorized" || view.state === "denied" ? (
          <Button variant="outline" disabled={busy} onClick={handleSignOut}>
            Sign out
          </Button>
        ) : null}
      </header>
      {view.state === "authorized" ? <TagCatalog key={view.key[2]} session={view} /> : null}
      {view.state === "loading" ? (
        <p role="status" className="flex items-center gap-2">
          <Spinner />
          Checking your session…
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
