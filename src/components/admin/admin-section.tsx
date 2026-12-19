export function AdminSection({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div>
      <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--rust)]">{eyebrow}</p>
      <h1 className="font-serif text-5xl tracking-[-0.045em] sm:text-6xl">{title}</h1>
      <p className="mt-6 max-w-2xl border-y border-[var(--line)] py-5 text-sm leading-7 text-[var(--muted)]">{description}</p>
      <p role="status" className="mt-6 text-xs font-bold uppercase tracking-[0.12em] text-[var(--muted)]">Server authentication required</p>
    </div>
  );
}
