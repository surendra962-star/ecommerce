export default function Loading() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-[1440px] items-center justify-center px-5" aria-live="polite" aria-busy="true">
      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--muted)]">Loading</p>
    </main>
  );
}
