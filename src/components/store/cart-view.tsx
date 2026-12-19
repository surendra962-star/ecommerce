"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { CartSummary } from "@/modules/cart/types";
import { formatPriceMinor } from "@/modules/catalog/validation";

export function CartView() {
  const [cart, setCart] = useState<CartSummary | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void fetch("/api/cart", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Cart unavailable");
        const result = await response.json();
        if (active) setCart(result);
      })
      .catch(() => {
        if (active) setError("Could not load your bag.");
      });
    return () => {
      active = false;
    };
  }, []);

  async function updateQuantity(variantId: string, quantity: number) {
    const response = await fetch("/api/cart", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ variantId, quantity }),
    });
    const result = await response.json();
    if (!response.ok) setError(result.message ?? "Could not update quantity.");
    else setCart(result);
    window.dispatchEvent(new CustomEvent("cart:changed"));
  }

  async function removeItem(variantId: string) {
    const response = await fetch("/api/cart", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ variantId }),
    });
    if (response.ok) setCart(await response.json());
    else setError("Could not remove this item.");
    window.dispatchEvent(new CustomEvent("cart:changed"));
  }

  if (!cart) {
    return <p className="border-t border-[var(--line)] py-12 text-sm text-[var(--muted)]" aria-live="polite">Loading your bag…</p>;
  }

  if (cart.items.length === 0) {
    return (
      <div className="border-t border-[var(--line)] py-16 text-center">
        <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--rust)]">Your bag</p>
        <h1 className="font-serif text-6xl tracking-[-0.045em]">It is empty</h1>
        <p className="mx-auto mt-5 max-w-md text-sm leading-7 text-[var(--muted)]">Explore the catalogue and add a considered object to your bag.</p>
        <Link href="/shop" className="button button-primary mt-8">Explore all goods <span aria-hidden="true">→</span></Link>
      </div>
    );
  }

  return (
    <div>
      {error && <p role="alert" className="mb-5 border border-[var(--rust)] px-4 py-3 text-sm">{error}</p>}
      {cart.changedPrices && (
        <p role="status" className="mb-5 border border-[var(--line)] px-4 py-3 text-sm">Prices have been refreshed from the catalogue. Your new totals are shown below.</p>
      )}
      {cart.unavailableItems && (
        <p role="alert" className="mb-5 border border-[var(--rust)] px-4 py-3 text-sm">One or more items have changed stock availability. Review quantities before checkout.</p>
      )}
      <div className="grid gap-10 lg:grid-cols-[1fr_340px]">
        <div className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {cart.items.map((item) => (
            <article key={item.variantId} className="grid grid-cols-[112px_1fr] gap-5 py-5 sm:grid-cols-[140px_1fr]">
              <div className="relative aspect-[4/5] bg-[var(--paper-deep)]">
                <Image src={item.image} alt={item.altText} fill sizes="140px" className="object-cover" />
              </div>
              <div className="flex min-w-0 flex-col justify-between">
                <div>
                  <Link href={`/products/${item.productSlug}`} className="font-serif text-2xl">{item.productName}</Link>
                  <p className="mt-1 text-xs text-[var(--muted)]">{item.variantName}</p>
                  {item.stockQuantity === 0 && <p className="mt-2 text-xs font-bold text-[var(--rust)]">Unavailable</p>}
                  {item.stockQuantity > 0 && item.quantity > item.stockQuantity && (
                    <p className="mt-2 text-xs font-bold text-[var(--rust)]">Only {item.stockQuantity} available</p>
                  )}
                </div>
                <div className="mt-5 flex items-end justify-between gap-4">
                  <label className="text-[10px] font-bold uppercase tracking-[0.12em]">
                    Quantity
                    <select
                      value={item.quantity}
                      onChange={(event) => updateQuantity(item.variantId, Number(event.target.value))}
                      className="mt-2 block h-11 border border-[var(--line)] bg-transparent px-3"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((quantity) => <option key={quantity} value={quantity}>{quantity}</option>)}
                    </select>
                  </label>
                  <div className="text-right">
                    <p className="font-serif text-xl">{formatPriceMinor(item.lineTotalMinor, item.currency)}</p>
                    <button type="button" className="mt-2 text-xs underline underline-offset-4" onClick={() => removeItem(item.variantId)}>Remove</button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>

        <aside className="h-fit border border-[var(--line)] p-6 lg:sticky lg:top-32">
          <h2 className="font-serif text-3xl">Summary</h2>
          <dl className="mt-6 space-y-4 border-b border-[var(--line)] pb-6 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-[var(--muted)]">Subtotal</dt><dd>{formatPriceMinor(cart.subtotalMinor, cart.currency)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[var(--muted)]">Shipping</dt><dd>Calculated later</dd></div>
          </dl>
          <Link
            href="/checkout"
            className={`button button-primary mt-6 w-full ${cart.unavailableItems ? "pointer-events-none opacity-40" : ""}`}
            aria-disabled={cart.unavailableItems}
          >
            <span>Checkout</span><span aria-hidden="true">→</span>
          </Link>
          {cart.unavailableItems && <p className="mt-3 text-xs text-[var(--rust)]">Unavailable items block checkout.</p>}
        </aside>
      </div>
    </div>
  );
}
