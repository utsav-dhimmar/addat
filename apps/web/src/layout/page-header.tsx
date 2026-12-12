/** The single page heading for content and recovery views. */
export function PageHeader({ title }: { title: string }) {
  return <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>;
}
