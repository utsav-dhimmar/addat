import { PageHeader } from "@/layout/page-header";
import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import type { AccessState, VerifiedSession } from "@/features/auth/auth.types";
import { usePlannerAuth } from "@/features/auth/use-planner-auth";

const VerifiedSessionContext = createContext<VerifiedSession | undefined>(undefined);

/** Reads the one verified session owned by the protected layout. */
export function useVerifiedSession(): VerifiedSession {
  const session = useContext(VerifiedSessionContext);
  if (!session) throw new Error("A protected view needs the verified session provider");
  return session;
}

/** Shared access states so protected pages never render their own sign-in flow. */
export function AccessStateView({
  view,
  busy,
  onSignIn,
  onSignOut,
}: {
  view: Exclude<AccessState, { state: "authorized" }>;
  busy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}) {
  return (
    <div className="flex flex-col items-start gap-3">
      <PageHeader
        title={
          view.state === "loading"
            ? "Account check"
            : view.state === "denied"
              ? "Access denied"
              : view.state === "error"
                ? "Session unavailable"
                : "Sign in"
        }
      />
      {view.state === "loading" ? (
        <p role="status" className="flex items-center gap-2">
          <Spinner aria-hidden="true" /> Checking your session…
        </p>
      ) : null}
      {view.state === "denied" ? (
        <Alert role="alert" variant="destructive">
          <AlertDescription>
            This Google account does not have access. Sign out to use another account.
          </AlertDescription>
        </Alert>
      ) : null}
      {view.state === "signed-out" || view.state === "error" ? (
        <div className="flex flex-col items-start gap-3">
          {view.message ? (
            <Alert role="alert" variant="destructive">
              <AlertDescription>{view.message}</AlertDescription>
            </Alert>
          ) : null}
          <Button disabled={busy} onClick={onSignIn}>
            Sign in with Google
          </Button>
        </div>
      ) : null}
      {view.state === "denied" ? (
        <Button variant="outline" disabled={busy} onClick={onSignOut}>
          Sign out
        </Button>
      ) : null}
    </div>
  );
}

/**
 * The single gate beneath the pathless protected route. It verifies once per
 * observation and only mounts private children after a successful check.
 */
export function AccessGate({ children }: { children: (session: VerifiedSession) => ReactNode }) {
  const { view, busy, handleSignIn, handleSignOut } = usePlannerAuth();
  if (view.state !== "authorized") {
    return (
      <AccessStateView view={view} busy={busy} onSignIn={handleSignIn} onSignOut={handleSignOut} />
    );
  }
  return (
    <VerifiedSessionContext.Provider value={view.session}>
      <div className="mb-4 flex justify-end">
        <Button variant="outline" disabled={busy} onClick={handleSignOut}>
          Sign out
        </Button>
      </div>
      {children(view.session)}
    </VerifiedSessionContext.Provider>
  );
}
