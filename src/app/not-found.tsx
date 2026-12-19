import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main-content" className="mx-auto flex min-h-[70vh] max-w-[1440px] items-center justify-center px-5 py-16 text-center">
      <div>
        <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--rust)]">404</p>
        <h1 className="font-serif text-6xl tracking-[-0.045em]">Page not found</h1>
        <p className="mt-5 text-sm text-[var(--muted)]">The page may have moved or no longer exists.</p>
        <Link href="/" className="button button-primary mt-8">Return home</Link>
      </div>
    </main>
  );
}
