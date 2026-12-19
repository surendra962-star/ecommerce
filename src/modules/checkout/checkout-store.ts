import { randomUUID } from "node:crypto";
import { getCart } from "../cart/cart-store";
import type { CheckoutSnapshot, DeliveryDetails } from "./types";

interface Reservation {
  cartId: string;
  variantId: string;
  quantity: number;
  expiresAt: number;
}

const reservations = new Map<string, Reservation[]>();
const snapshots = new Map<string, CheckoutSnapshot>();
const idempotency = new Map<string, CheckoutSnapshot>();
const reservationMinutes = 15;

export function createCheckoutSnapshot(
  cartId: string,
  delivery: DeliveryDetails,
  idempotencyKey?: string,
): { ok: true; snapshot: CheckoutSnapshot } | { ok: false; message: string } {
  if (idempotencyKey) {
    const completed = idempotency.get(`${cartId}:${idempotencyKey}`);
    if (completed) return { ok: true, snapshot: completed };
  }

  const cart = getCart(cartId);
  if (cart.items.length === 0) return { ok: false, message: "Your bag is empty." };
  if (cart.unavailableItems) {
    return { ok: false, message: "Resolve unavailable or over-stocked items before continuing." };
  }

  const now = Date.now();
  const activeReservations = (reservations.get(cartId) ?? []).filter(
    (reservation) => reservation.expiresAt > now,
  );
  const reservedByVariant = new Map<string, number>();
  for (const reservation of activeReservations) {
    reservedByVariant.set(
      reservation.variantId,
      (reservedByVariant.get(reservation.variantId) ?? 0) + reservation.quantity,
    );
  }

  for (const item of cart.items) {
    const alreadyReserved = reservedByVariant.get(item.variantId) ?? 0;
    if (alreadyReserved + item.quantity > item.stockQuantity) {
      return { ok: false, message: `Stock for ${item.productName} changed while preparing checkout.` };
    }
  }

  const expiresAt = now + reservationMinutes * 60 * 1000;
  const nextReservations = cart.items.map((item) => ({
    cartId,
    variantId: item.variantId,
    quantity: item.quantity,
    expiresAt,
  }));
  reservations.set(cartId, nextReservations);

  const snapshot: CheckoutSnapshot = {
    id: randomUUID(),
    publicReference: `CG-${now.toString(36).toUpperCase()}-${randomUUID().slice(0, 6).toUpperCase()}`,
    cartId,
    currency: "INR",
    items: cart.items.map((item) => ({
      variantId: item.variantId,
      sku: item.variantId,
      name: item.productName,
      variantName: item.variantName,
      quantity: item.quantity,
      unitPriceMinor: item.unitPriceMinor,
      lineTotalMinor: item.lineTotalMinor,
      currency: "INR",
    })),
    delivery,
    subtotalMinor: cart.subtotalMinor,
    shippingMinor: null,
    taxMinor: null,
    totalMinor: null,
    shippingStatus: "rules_pending",
    taxStatus: "rules_pending",
    reservationExpiresAt: new Date(expiresAt).toISOString(),
    createdAt: new Date(now).toISOString(),
    status: "checkout_snapshot",
  };

  snapshots.set(snapshot.id, snapshot);
  if (idempotencyKey) idempotency.set(`${cartId}:${idempotencyKey}`, snapshot);
  return { ok: true, snapshot };
}

export function getCheckoutSnapshot(checkoutId: string): CheckoutSnapshot | undefined {
  return snapshots.get(checkoutId);
}
