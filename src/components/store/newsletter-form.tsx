"use client";

import { FormEvent, useState } from "react";

export function NewsletterForm() {
  const [submitted, setSubmitted] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
  }

  if (submitted) {
    return <p role="status" className="text-sm">Thank you. You are on the list.</p>;
  }

  return (
    <form className="w-full max-w-md" onSubmit={submit}>
      <label htmlFor="newsletter-email" className="mb-3 block text-[11px] font-bold uppercase tracking-[0.16em]">
        Occasional letters by email
      </label>
      <div className="flex border-b border-[var(--paper)]">
        <input
          id="newsletter-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="Email address"
          className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--paper)]"
        />
        <button type="submit" className="px-2 text-[11px] font-bold uppercase tracking-[0.12em]" aria-label="Subscribe">
          Join →
        </button>
      </div>
    </form>
  );
}
