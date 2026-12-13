/** The Addat mark: a year ring with today's hand, set in marigold. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" aria-hidden="true" className={className}>
      <circle cx="20" cy="20" r="16" stroke="currentColor" strokeWidth="2.4" />
      <circle cx="20" cy="20" r="11" stroke="currentColor" strokeWidth="1" opacity="0.3" />
      <path
        d="M20 20 27.6 10.6"
        className="stroke-marigold"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <circle cx="20" cy="20" r="3.4" className="fill-marigold" />
    </svg>
  );
}
