import { PageHeader } from "@/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader } from "@repo/ui/components/card";
import { useVerifiedSession } from "@/features/auth/access-gate";

/** Route page for the signed-in planner placeholder. */
export function PlannerPage() {
  const session = useVerifiedSession();
  return (
    <Card className="mt-5 max-w-2xl">
      <CardHeader>
        <PageHeader title="Planner" />
        <CardDescription>
          Signed in as {session.session.email ?? session.session.uid}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p>Weekly and yearly planning are coming soon.</p>
      </CardContent>
    </Card>
  );
}
