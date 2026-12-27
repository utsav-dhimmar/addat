import { Component, Suspense } from "react";
import type { ReactNode } from "react";

type DeferredPanelProps = {
  pending: string | null;
  failed: string;
  children: ReactNode;
};

/** Contains lazy UI failures so the surrounding view and its controls stay mounted. */
export class DeferredPanel extends Component<DeferredPanelProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    const { pending, failed, children } = this.props;
    if (this.state.failed)
      return (
        <p role="alert" className="text-destructive">
          {failed}
        </p>
      );
    return (
      <Suspense
        fallback={
          pending ? (
            <p role="status" className="text-muted-foreground">
              {pending}
            </p>
          ) : null
        }
      >
        {children}
      </Suspense>
    );
  }
}
