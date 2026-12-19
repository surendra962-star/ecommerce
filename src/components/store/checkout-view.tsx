"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import type { CartSummary } from "@/modules/cart/types";
import type { CheckoutSnapshot } from "@/modules/checkout/types";
import { formatPriceMinor } from "@/modules/catalog/validation";

const fields = [
  ["fullName", "Full name", "text", "name"],
  ["email", "Email address", "email", "email"],
  ["phone", "Mobile number", "tel", "tel"],
  ["addressLine1", "Address line 1", "text", "address-line1"],
  ["addressLine2", "Address line 2 (optional)", "text", "address-line2"],
  ["city", "City", "text", "address-level2"],
  ["state", "State", "text", "address-level1"],
  ["postalCode", "PIN code", "text", "postal-code"],
] as const;

export function CheckoutView() {
  const [cart, setCart] = useState<CartSummary | null>(null);
  const [snapshot, setSnapshot] = useState<CheckoutSnapshot | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState("");

  useEffect(() => {
    let active = true;
    void fetch("/api/cart", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Cart unavailable");
        const result = await response.json();
        if (active) setCart(result);
      })
      .catch(() => {
        if (active) setError("Could not load the bag.");
      });
    return () => {
      active = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const delivery = Object.fromEntries(fields.map(([name]) => [name, String(form.get(name) ?? "")]));
    delivery.country = "India";

    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": globalThis.crypto.randomUUID(),
        },
        body: JSON.stringify({ delivery }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.message ?? "Could not prepare checkout.");
        return;
      }

      setSnapshot(result);
      window.dispatchEvent(new CustomEvent("cart:changed"));
    } catch {
      setError("Could not reach the checkout service.");
    } finally {
      setSubmitting(false);
    }
  }

  async function preparePayment() {
    if (!snapshot) return;
    setPaymentMessage("");
    try {
      const response = await fetch("/api/payments/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkoutId: snapshot.id }),
      });
      const result = await response.json();
      setPaymentMessage(result.message ?? "Payment provider is ready for configuration.");
    } catch {
      setPaymentMessage("Could not contact the payment provider.");
    }
  }

  if (!cart) {
    return <p className="border-t border-[var(--line)] py-12 text-sm text-[var(--muted)]" aria-live="polite">Loading checkout…</p>;
  }

  if (snapshot) {
    return (
      <div className="grid gap-10 lg:grid-cols-[1fr_340px]">
        <div className="border-t border-[var(--line)] py-10">
          <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--rust)]">Immutable checkout snapshot</p>
          <h1 className="font-serif text-5xl tracking-[-0.045em] sm:text-6xl">Details prepared</h1>
          <p className="mt-5 max-w-xl text-sm leading-7 text-[var(--muted)]">
            Reference <strong>{snapshot.publicReference}</strong>. The item and delivery snapshot is reserved for 15 minutes.
            No payment or order placement has occurred.
          </p>
          <div className="mt-8 border-y border-[var(--line)] py-6">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em]">Deliver to</p>
            <address className="mt-3 text-sm leading-7 not-italic">
              {snapshot.delivery.fullName}<br />
              {snapshot.delivery.addressLine1}<br />
              {snapshot.delivery.addressLine2 && <>{snapshot.delivery.addressLine2}<br /></>}
              {snapshot.delivery.city}, {snapshot.delivery.state} {snapshot.delivery.postalCode}<br />
              India
            </address>
          </div>
          <p role="status" className="mt-6 border border-[var(--line)] px-4 py-4 text-sm">
            Shipping and tax rules are pending approval. Final payment and order confirmation are not available in this phase.
          </p>
        </div>
        <aside className="h-fit border border-[var(--line)] p-6">
          <h2 className="font-serif text-3xl">Snapshot</h2>
          <dl className="mt-6 space-y-4 border-b border-[var(--line)] pb-6 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-[var(--muted)]">Subtotal</dt><dd>{formatPriceMinor(snapshot.subtotalMinor, "INR")}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[var(--muted)]">Shipping</dt><dd>Rules pending</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[var(--muted)]">Tax</dt><dd>Rules pending</dd></div>
            <div className="flex justify-between gap-4 font-bold"><dt>Total</dt><dd>Not finalised</dd></div>
          </dl>
          <button type="button" className="button button-primary mt-6 w-full" onClick={preparePayment}>
            <span>Prepare payment</span><span aria-hidden="true">→</span>
          </button>
          {paymentMessage && <p role="status" className="mt-3 text-sm text-[var(--muted)]">{paymentMessage}</p>}
          <Link href="/cart" className="button button-secondary mt-6 w-full"><span>Return to bag</span><span aria-hidden="true">→</span></Link>
        </aside>
      </div>
    );
  }

  if (cart.items.length === 0) {
    return (
      <div className="border-t border-[var(--line)] py-16 text-center">
        <h1 className="font-serif text-6xl tracking-[-0.045em]">Your bag is empty</h1>
        <Link href="/shop" className="button button-primary mt-8">Explore all goods <span aria-hidden="true">→</span></Link>
      </div>
    );
  }

  if (cart.unavailableItems) {
    return (
      <div className="border-t border-[var(--line)] py-16">
        <p role="alert" className="max-w-xl border border-[var(--rust)] px-5 py-4 text-sm">Resolve unavailable or over-stocked items in the bag before continuing.</p>
        <Link href="/cart" className="button button-primary mt-6">Return to bag</Link>
      </div>
    );
  }

  return (
    <div>
      {error && <p role="alert" className="mb-6 border border-[var(--rust)] px-4 py-3 text-sm">{error}</p>}
      <div className="grid gap-10 lg:grid-cols-[1fr_340px]">
        <form onSubmit={submit} className="border-t border-[var(--line)] pt-8">
          <h2 className="mb-7 font-serif text-4xl">Delivery details</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            {fields.map(([name, label, type, autoComplete]) => (
              <label key={name} className={`${name === "addressLine1" || name === "addressLine2" ? "sm:col-span-2" : ""} text-[11px] font-bold uppercase tracking-[0.12em]`}>
                {label}
                <input
                  name={name}
                  type={type}
                  autoComplete={autoComplete}
                  required={!name.includes("Line2")}
                  maxLength={name === "postalCode" ? 6 : name === "phone" ? 10 : 120}
                  className="mt-2 h-12 w-full border border-[var(--line)] bg-transparent px-3 text-sm font-normal normal-case tracking-normal"
                />
              </label>
            ))}
            <label className="sm:col-span-2 text-[11px] font-bold uppercase tracking-[0.12em]">
              Country
              <input value="India" readOnly className="mt-2 h-12 w-full border border-[var(--line)] bg-[var(--paper-deep)] px-3 text-sm font-normal normal-case tracking-normal" />
            </label>
          </div>
          <button type="submit" className="button button-primary mt-8 w-full" disabled={submitting}>
            <span>{submitting ? "Preparing…" : "Prepare checkout"}</span><span aria-hidden="true">→</span>
          </button>
        </form>
        <aside className="h-fit border border-[var(--line)] p-6 lg:sticky lg:top-32">
          <h2 className="font-serif text-3xl">Bag summary</h2>
          <div className="mt-6 divide-y divide-[var(--line)] border-y border-[var(--line)]">
            {cart.items.map((item) => (
              <div key={item.variantId} className="flex justify-between gap-4 py-4 text-sm">
                <div><p>{item.productName}</p><p className="mt-1 text-xs text-[var(--muted)]">{item.variantName} · Qty {item.quantity}</p></div>
                <p>{formatPriceMinor(item.lineTotalMinor, item.currency)}</p>
              </div>
            ))}
          </div>
          <dl className="mt-6 space-y-4 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-[var(--muted)]">Subtotal</dt><dd>{formatPriceMinor(cart.subtotalMinor, cart.currency)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[var(--muted)]">Shipping</dt><dd>Rules pending</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[var(--muted)]">Tax</dt><dd>Rules pending</dd></div>
          </dl>
        </aside>
      </div>
    </div>
  );
}
