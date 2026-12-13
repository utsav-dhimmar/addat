import { cn } from "@repo/ui/lib/utils";

type PageHeaderProps = {
  title: string;
  /** A short ledger caption above the title, e.g. the view's purpose. */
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
    <header className={cn("reveal flex flex-col gap-3", className)}>
      {eyebrow ? (
        <p className="eyebrow flex items-center gap-2.5 text-primary">
          <span aria-hidden="true" className="h-[3px] w-5 rounded-full bg-marigold" />
          {eyebrow}
        </p>
      ) : null}
      <h1 className="font-display text-[2.75rem] leading-[1.02] tracking-tight text-ink sm:text-6xl">
        {title}
      </h1>
      {description ? (
        <p className="max-w-[58ch] text-base leading-relaxed text-muted-foreground">
          {description}
        </p>
      ) : null}
    </header>
  );
}
