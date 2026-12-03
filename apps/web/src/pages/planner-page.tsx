import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Spinner } from "@repo/ui/components/spinner";
import { usePlannerAuth } from "@/auth/use-planner-auth";

export function PlannerPage() {
  const { view, busy, handleSignIn, handleSignOut } = usePlannerAuth();

  if (view.state === "loading") {
    return (
      <div role="status" className="flex items-center gap-2">
        <Spinner aria-hidden="true" /> Checking access…
      </div>
    );
  }

  if (view.state === "authorized") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Planner</CardTitle>
          <CardDescription>Signed in as {view.session.email ?? view.session.uid}</CardDescription>
        </CardHeader>
        <CardContent>
          <p>Your planner is ready for future features.</p>
        </CardContent>
        <CardFooter>
          <Button variant="outline" disabled={busy} onClick={() => void handleSignOut()}>
            Sign out
          </Button>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Planner access</CardTitle>
        <CardDescription>Sign in with the Google account allowed for this planner.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {view.state === "denied" && (
          <Alert variant="destructive">
            <AlertTitle>Access denied</AlertTitle>
            <AlertDescription>This Google account cannot access the planner.</AlertDescription>
          </Alert>
        )}
        {view.state === "error" && (
          <Alert variant="destructive">
            <AlertTitle>Sign-in unavailable</AlertTitle>
            <AlertDescription>{view.message}</AlertDescription>
          </Alert>
        )}
        {view.state === "signed-out" && view.message && (
          <Alert>
            <AlertTitle>Sign-in needed</AlertTitle>
            <AlertDescription>{view.message}</AlertDescription>
          </Alert>
        )}
        <Button disabled={busy} onClick={() => void handleSignIn()}>
          {busy && <Spinner data-icon="inline-start" />} Sign in with Google
        </Button>
        {view.state === "denied" && (
          <Button variant="outline" disabled={busy} onClick={() => void handleSignOut()}>
            Sign out
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
