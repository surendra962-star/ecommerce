"use client";

import { useEffect, useState } from "react";

export function WishlistButton({
  productSlug,
  compact = false,
}: {
  productSlug: string;
  compact?: boolean;
}) {
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch("/api/wishlist", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const result = await response.json();
        if (active) setSaved(result.productSlugs.includes(productSlug));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [productSlug]);

  async function toggle() {
    setBusy(true);
    try {
      const response = await fetch("/api/wishlist", {
        method: saved ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productSlug }),
      });
      if (!response.ok) return;
      const result = await response.json();
      setSaved(result.productSlugs.includes(productSlug));
      window.dispatchEvent(new CustomEvent("wishlist:changed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={saved}
      aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
      className={
        compact
          ? "flex min-h-11 min-w-11 items-center justify-center border border-[var(--line)] bg-[var(--paper)] text-xl"
          : "button button-secondary w-full"
      }
    >
      {compact ? <span aria-hidden="true">{saved ? "♥" : "♡"}</span> : (
        <>
          <span>{saved ? "Saved to wishlist" : "Save to wishlist"}</span>
          <span aria-hidden="true">{saved ? "♥" : "♡"}</span>
        </>
      )}
    </button>
  );
}
