import Link from "next/link";

export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-8">
      <ol className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
        {items.map((item, index) => (
          <li key={item.label} className="flex items-center gap-2">
            {item.href ? <Link href={item.href}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}
            {index < items.length - 1 && <span aria-hidden="true">/</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function EmptyState({
  eyebrow,
  title,
  description,
  actionLabel,
  actionHref,
}: {
  eyebrow: string;
  title: string;
  description: string;
  actionLabel: string;
  actionHref: string;
}) {
  return (
    <div className="mx-auto max-w-xl border-t border-[var(--line)] py-16 text-center">
      <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--rust)]">{eyebrow}</p>
      <h1 className="font-serif text-5xl tracking-[-0.045em] sm:text-6xl">{title}</h1>
      <p className="mx-auto mt-5 max-w-md text-sm leading-7 text-[var(--muted)]">{description}</p>
      <Link className="button button-primary mt-8" href={actionHref}>
        {actionLabel}
        <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
