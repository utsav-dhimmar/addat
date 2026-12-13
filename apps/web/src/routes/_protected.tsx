import { Outlet, createFileRoute } from "@tanstack/react-router";
import { AccessGate } from "@/features/auth/access-gate";

/** Pathless layout that owns one verified session for its protected children. */
export const Route = createFileRoute("/_protected")({
  component: ProtectedLayout,
});

function ProtectedLayout() {
  return <AccessGate>{(session) => <Outlet key={session.key[2]} />}</AccessGate>;
}
