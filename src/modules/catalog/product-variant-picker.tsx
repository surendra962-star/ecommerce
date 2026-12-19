"use client";

import { useState } from "react";
import type { CatalogueVariant } from "./types";
import { formatPriceMinor, validateVariantSelection } from "./validation";

export function ProductVariantPicker({ variants }: { variants: CatalogueVariant[] }) {
  const availableVariants = variants.filter((variant) => variant.stockQuantity > 0);
  const [variantId, setVariantId] = useState(availableVariants[0]?.id ?? "");
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState("");
  const selected = variants.find((variant) => variant.id === variantId);

  async function addToBag() {
    const result = validateVariantSelection(
      variantId,
      quantity,
      availableVariants.map((variant) => variant.id),
      selected?.stockQuantity,
    );
    if (!result.valid) {
      setMessage(result.message);
      return;
    }

    try {
      const response = await fetch("/api/cart", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": globalThis.crypto.randomUUID(),
        },
        body: JSON.stringify({ variantId, quantity }),
      });
      const cart = await response.json();
      if (!response.ok) {
        setMessage(cart.message ?? "Could not add this item.");
        return;
      }
      setMessage("Added to your bag.");
      window.dispatchEvent(new CustomEvent("cart:changed"));
    } catch {
      setMessage("Could not reach the cart service. Please try again.");
    }
  }

  return (
    <div>
      <fieldset>
        <legend className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em]">Variant</legend>
        <div className="flex flex-wrap gap-2">
          {variants.map((variant) => (
            <button
              key={variant.id}
              type="button"
              disabled={variant.stockQuantity === 0}
              onClick={() => setVariantId(variant.id)}
              aria-pressed={variantId === variant.id}
              className="min-h-11 border border-[var(--line)] px-4 text-sm disabled:cursor-not-allowed disabled:opacity-40 data-[selected=true]:border-[var(--foreground)]"
              data-selected={variantId === variant.id}
            >
              {variant.name}
            </button>
          ))}
        </div>
      </fieldset>

      {selected && (
        <div className="mt-6 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs text-[var(--muted)]">SKU {selected.sku}</p>
            <p className="mt-1 font-serif text-3xl">{formatPriceMinor(selected.priceMinor, selected.currency)}</p>
          </div>
          <label className="text-[11px] font-bold uppercase tracking-[0.12em]">
            Qty
            <input
              type="number"
              min="1"
              max="10"
              value={quantity}
              onChange={(event) => setQuantity(Number(event.target.value))}
              className="ml-3 h-11 w-16 border border-[var(--line)] bg-transparent px-3 text-center"
            />
          </label>
        </div>
      )}

      <button type="button" className="button button-primary mt-7 w-full" onClick={addToBag} disabled={!selected || selected.stockQuantity === 0}>
        <span>{selected && selected.stockQuantity > 0 ? "Add to bag" : "Unavailable"}</span>
        <span aria-hidden="true">→</span>
      </button>
      <p role="status" className="mt-3 min-h-5 text-sm text-[var(--muted)]">{message}</p>
    </div>
  );
}
