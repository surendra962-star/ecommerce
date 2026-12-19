import { describe, expect, it } from "vitest";
import {
  addWishlistItem,
  getWishlist,
  getWishlistProducts,
  mergeGuestWishlist,
  removeWishlistItem,
} from "../../src/modules/wishlist/wishlist-store";

describe("wishlist", () => {
  it("starts empty for an unknown wishlist", () => {
    expect(getWishlist("wishlist-empty-test")).toEqual({
      productSlugs: [],
      count: 0,
    });
  });

  it("adds a published product and prevents duplicates", () => {
    addWishlistItem("wishlist-add-test", "stoneware-cup");
    const repeated = addWishlistItem("wishlist-add-test", "stoneware-cup");
    expect(repeated.count).toBe(1);
  });

  it("removes a saved product", () => {
    addWishlistItem("wishlist-remove-test", "washed-linen-throw");
    expect(removeWishlistItem("wishlist-remove-test", "washed-linen-throw").count).toBe(0);
  });

  it("rejects an unknown product", () => {
    expect(() => addWishlistItem("wishlist-invalid-test", "missing-product")).toThrow(RangeError);
  });

  it("returns saved catalogue products", () => {
    addWishlistItem("wishlist-products-test", "canvas-field-tote");
    expect(getWishlistProducts("wishlist-products-test").map((product) => product.slug)).toContain(
      "canvas-field-tote",
    );
  });

  it("merges guest saved products into a signed wishlist", () => {
    addWishlistItem("guest-wishlist-test", "stoneware-cup");
    addWishlistItem("guest-wishlist-test", "washed-linen-throw");
    addWishlistItem("signed-wishlist-test", "stoneware-cup");
    const merged = mergeGuestWishlist("guest-wishlist-test", "signed-wishlist-test");
    expect(merged.count).toBe(2);
  });
});
