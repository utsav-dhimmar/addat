import { cn } from "@repo/ui/lib/utils";

type PageHeaderProps = {
  title: string;
  /** Optional context displayed alongside the title. */
  eyebrow?: string | undefined;
  description?: string | undefined;
  className?: string | undefined;
};

/**
 * The single page heading shared by content and recovery views.
 * The title is the page's one `h1`; its accessible name is exactly `title`.
 */
export function PageHeader({ title, eyebrow, description, className }: PageHeaderProps) {
  return (
    <header className={cn("flex min-w-0 flex-col gap-2", className)}>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1>{title}</h1>
        {eyebrow ? <span className="text-sm text-muted-foreground">{eyebrow}</span> : null}
      </div>
      {description ? (
        <p className="max-w-[58ch] text-base leading-relaxed text-muted-foreground">
          {description}
        </p>
      ) : null}
    </header>
  );
}
