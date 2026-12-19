import type { CatalogueProduct } from "../catalog/types";
import { getPublishedProducts } from "../catalog/data";
import type { WishlistSummary } from "./types";

interface WishlistRecord {
  productSlugs: Set<string>;
  expiresAt: number;
}

const wishlists = new Map<string, WishlistRecord>();
const lifetimeMs = 180 * 24 * 60 * 60 * 1000;

function getRecord(wishlistId: string): WishlistRecord {
  const existing = wishlists.get(wishlistId);
  if (existing && existing.expiresAt > Date.now()) return existing;
  const record = { productSlugs: new Set<string>(), expiresAt: Date.now() + lifetimeMs };
  wishlists.set(wishlistId, record);
  return record;
}

export function getWishlist(wishlistId: string): WishlistSummary {
  const record = getRecord(wishlistId);
  record.expiresAt = Date.now() + lifetimeMs;
  const productSlugs = [...record.productSlugs].filter((slug) =>
    getPublishedProducts().some((product) => product.slug === slug),
  );
  return { productSlugs, count: productSlugs.length };
}

export function addWishlistItem(wishlistId: string, productSlug: string): WishlistSummary {
  const product = getPublishedProducts().find((candidate) => candidate.slug === productSlug);
  if (!product) throw new RangeError("The selected product no longer exists.");
  getRecord(wishlistId).productSlugs.add(productSlug);
  return getWishlist(wishlistId);
}

export function removeWishlistItem(wishlistId: string, productSlug: string): WishlistSummary {
  getRecord(wishlistId).productSlugs.delete(productSlug);
  return getWishlist(wishlistId);
}

export function mergeGuestWishlist(guestWishlistId: string, signedWishlistId: string): WishlistSummary {
  const guest = getRecord(guestWishlistId);
  const signed = getRecord(signedWishlistId);
  guest.productSlugs.forEach((slug) => signed.productSlugs.add(slug));
  guest.productSlugs.clear();
  return getWishlist(signedWishlistId);
}

export function getWishlistProducts(wishlistId: string): CatalogueProduct[] {
  const slugs = new Set(getWishlist(wishlistId).productSlugs);
  return getPublishedProducts().filter((product) => slugs.has(product.slug));
}
