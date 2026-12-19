import type { CatalogueVariant } from "../catalog/types";
import { getPublishedProducts } from "../catalog/data";
import type { CartItem, CartLine, CartSummary } from "./types";

interface CartRecord {
  lines: CartLine[];
  expiresAt: number;
  snapshots: Record<string, { priceMinor: number; currency: "INR" }>;
}

const carts = new Map<string, CartRecord>();
const idempotency = new Map<string, CartSummary>();
const lifetimeMs = 30 * 24 * 60 * 60 * 1000;

export function findVariant(variantId: string): {
  productName: string;
  productSlug: string;
  variant: CatalogueVariant;
} | undefined {
  for (const product of getPublishedProducts()) {
    const variant = product.variants.find((candidate) => candidate.id === variantId);
    if (variant) {
      return { productName: product.name, productSlug: product.slug, variant };
    }
  }
  return undefined;
}

function getRecord(cartId: string): CartRecord {
  const existing = carts.get(cartId);
  if (existing && existing.expiresAt > Date.now()) return existing;

  const record: CartRecord = {
    lines: [],
    expiresAt: Date.now() + lifetimeMs,
    snapshots: {},
  };
  carts.set(cartId, record);
  return record;
}

export function getCart(cartId: string): CartSummary {
  const record = getRecord(cartId);
  record.expiresAt = Date.now() + lifetimeMs;
  const items: CartItem[] = record.lines.flatMap((line) => {
    const match = findVariant(line.variantId);
    if (!match) return [];
    const snapshot = record.snapshots[line.variantId];
    const priceChanged = Boolean(snapshot && snapshot.priceMinor !== match.variant.priceMinor);

    return [{
      variantId: line.variantId,
      productName: match.productName,
      productSlug: match.productSlug,
      variantName: match.variant.name,
      quantity: line.quantity,
      unitPriceMinor: match.variant.priceMinor,
      currency: "INR",
      lineTotalMinor: match.variant.priceMinor * line.quantity,
      stockQuantity: match.variant.stockQuantity,
      image: match.variant.image,
      altText: match.variant.altText,
      priceChanged,
    }];
  });

  const subtotalMinor = items.reduce((total, item) => total + item.lineTotalMinor, 0);
  return {
    items,
    itemCount: items.reduce((total, item) => total + item.quantity, 0),
    subtotalMinor,
    currency: "INR",
    changedPrices: items.some((item) => item.priceChanged),
    unavailableItems: items.some((item) => item.quantity > item.stockQuantity || item.stockQuantity === 0),
  };
}

export function addCartItem(
  cartId: string,
  variantId: string,
  quantity: number,
  idempotencyKey?: string,
): { ok: true; cart: CartSummary } | { ok: false; message: string } {
  if (idempotencyKey) {
    const completed = idempotency.get(`${cartId}:${idempotencyKey}`);
    if (completed) return { ok: true, cart: completed };
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
    return { ok: false, message: "Quantity must be a whole number between 1 and 10." };
  }

  const match = findVariant(variantId);
  if (!match) return { ok: false, message: "The selected variant no longer exists." };
  if (match.variant.stockQuantity === 0) return { ok: false, message: "This variant is currently unavailable." };

  const record = getRecord(cartId);
  const existing = record.lines.find((line) => line.variantId === variantId);
  const nextQuantity = (existing?.quantity ?? 0) + quantity;
  if (nextQuantity > match.variant.stockQuantity) {
    return { ok: false, message: `Only ${match.variant.stockQuantity} units are available.` };
  }
  if (existing) existing.quantity = nextQuantity;
  else record.lines.push({ variantId, quantity });
  record.snapshots[variantId] = { priceMinor: match.variant.priceMinor, currency: "INR" };

  const cart = getCart(cartId);
  if (idempotencyKey) idempotency.set(`${cartId}:${idempotencyKey}`, cart);
  return { ok: true, cart };
}

export function updateCartItem(
  cartId: string,
  variantId: string,
  quantity: number,
): { ok: true; cart: CartSummary } | { ok: false; message: string } {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
    return { ok: false, message: "Quantity must be a whole number between 1 and 10." };
  }
  const match = findVariant(variantId);
  if (!match) return { ok: false, message: "The selected variant no longer exists." };
  if (quantity > match.variant.stockQuantity) {
    return { ok: false, message: `Only ${match.variant.stockQuantity} units are available.` };
  }

  const record = getRecord(cartId);
  const line = record.lines.find((candidate) => candidate.variantId === variantId);
  if (!line) return { ok: false, message: "The item is no longer in this cart." };
  line.quantity = quantity;
  return { ok: true, cart: getCart(cartId) };
}

export function removeCartItem(cartId: string, variantId: string): CartSummary {
  const record = getRecord(cartId);
  record.lines = record.lines.filter((line) => line.variantId !== variantId);
  delete record.snapshots[variantId];
  return getCart(cartId);
}

export function mergeGuestCart(guestCartId: string, signedCartId: string): CartSummary {
  const guest = getRecord(guestCartId);
  const signed = getRecord(signedCartId);

  for (const line of guest.lines) {
    const existing = signed.lines.find((candidate) => candidate.variantId === line.variantId);
    if (existing) existing.quantity = Math.min(existing.quantity + line.quantity, 10);
    else signed.lines.push({ ...line });
  }
  guest.lines = [];
  signed.lines = signed.lines.filter((line) => {
    const match = findVariant(line.variantId);
    return Boolean(match && match.variant.stockQuantity > 0);
  });
  return getCart(signedCartId);
}
