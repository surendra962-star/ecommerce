"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main-content" className="mx-auto flex min-h-[70vh] max-w-[1440px] items-center justify-center px-5 py-16 text-center">
      <div>
        <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--rust)]">Something went wrong</p>
        <h1 className="font-serif text-5xl tracking-[-0.045em]">We could not load this page</h1>
        <button type="button" className="button button-primary mt-8" onClick={reset}>Try again</button>
      </div>
    </main>
  );
}
