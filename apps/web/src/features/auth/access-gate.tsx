import { LogOut } from "lucide-react";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardHeader } from "@repo/ui/components/card";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Spinner } from "@repo/ui/components/spinner";
import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import { BrandMark } from "@/layout/brand";
import { PageHeader } from "@/layout/page-header";
import { YearDial } from "@/layout/year-dial";
import type { AccessState, VerifiedSession } from "@/features/auth/auth.types";
import { usePlannerAuth } from "@/features/auth/use-planner-auth";
import { useLocalDay } from "@/shared/local-day";

const VerifiedSessionContext = createContext<VerifiedSession | undefined>(undefined);

type GateView = Exclude<AccessState, { state: "authorized" }>;

const titles = {
  loading: "Account check",
  "signed-out": "Sign in",
  denied: "Access denied",
  error: "Session unavailable",
} as const satisfies Record<GateView["state"], string>;

/** Reads the one verified session owned by the protected layout. */
export function useVerifiedSession(): VerifiedSession {
  const session = useContext(VerifiedSessionContext);
  if (!session) throw new Error("A protected view needs the verified session provider");
  return session;
}

/** Google's four-colour mark for the sign-in key. Decorative beside the button's text. */
function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px]" data-icon="inline-start">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.77.43 3.45 1.18 4.94l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </svg>
  );
}

/** Shared access states so protected pages never render their own sign-in flow. */
export function AccessStateView({
  view,
  busy,
  onSignIn,
  onSignOut,
}: {
  view: GateView;
  busy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}) {
  const day = useLocalDay();
  return (
    <div className="mx-auto flex w-full max-w-md flex-col justify-center py-[6vh] lg:py-[10vh]">
      <Card className="reveal overflow-hidden rounded-2xl pt-0">
        <div className="desk flex items-center justify-between px-6 py-5 sm:px-7">
          <p className="flex items-center gap-3">
            <BrandMark className="size-10" />
            <span className="flex flex-col gap-1.5">
              <span className="font-display text-2xl leading-none">Addat</span>
              <span className="eyebrow text-muted-foreground">Private workspace</span>
            </span>
          </p>
          <YearDial day={day} detail="mark" className="w-14" />
        </div>
        <CardHeader className="gap-4 pt-7 sm:px-7">
          <PageHeader
            title={titles[view.state]}
            description={
              view.state === "signed-out"
                ? "Use your Google account to open your private workspace."
                : undefined
            }
          />
        </CardHeader>
        <CardContent className="flex flex-col items-start gap-4 pb-7 sm:px-7">
          {view.state === "loading" ? (
            <>
              <p role="status" className="flex items-center gap-2 text-muted-foreground">
                <Spinner aria-hidden="true" /> Checking your session…
              </p>
              <Skeleton aria-hidden="true" className="h-12 w-full rounded-full" />
            </>
          ) : null}
          {view.state === "denied" ? (
            <Alert role="alert" variant="destructive">
              <AlertDescription>
                This Google account does not have access. Sign out to use another account.
              </AlertDescription>
            </Alert>
          ) : null}
          {view.state === "signed-out" || view.state === "error" ? (
            <div className="flex w-full flex-col items-start gap-4">
              {view.message ? (
                <Alert role="alert" variant="destructive">
                  <AlertDescription>{view.message}</AlertDescription>
                </Alert>
              ) : null}
              <Button
                size="lg"
                variant="outline"
                className="w-full border-ink/15 bg-card hover:bg-secondary"
                disabled={busy}
                onClick={onSignIn}
              >
                <GoogleMark />
                Sign in with Google
              </Button>
            </div>
          ) : null}
          {view.state === "denied" ? (
            <Button variant="outline" disabled={busy} onClick={onSignOut}>
              Sign out
            </Button>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

/** The strip above every protected page: whose ledger this is, and the way out. */
function SessionBar({
  session,
  busy,
  onSignOut,
}: {
  session: VerifiedSession;
  busy: boolean;
  onSignOut: () => void;
}) {
  const identity = session.session.email ?? session.session.uid;
  return (
    <div className="reveal mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
      {/* An address is shown as typed, so this caption keeps its letter case. */}
      <p className="eyebrow flex items-center gap-2.5 tracking-[0.04em] text-muted-foreground normal-case">
        <span
          aria-hidden="true"
          className="grid size-6 shrink-0 place-items-center rounded-full bg-marigold font-sans text-xs font-semibold tracking-normal text-ink"
        >
          {identity.charAt(0).toUpperCase()}
        </span>
        Signed in as {identity}
      </p>
      <Button variant="outline" size="sm" disabled={busy} onClick={onSignOut}>
        <LogOut data-icon="inline-start" aria-hidden="true" />
        Sign out
      </Button>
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
      <SessionBar session={view.session} busy={busy} onSignOut={handleSignOut} />
      {children(view.session)}
    </VerifiedSessionContext.Provider>
  );
}
