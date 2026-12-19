import { describe, expect, it } from "vitest";
import {
  addCartItem,
  getCart,
  mergeGuestCart,
  removeCartItem,
  updateCartItem,
} from "../../src/modules/cart/cart-store";

describe("guest cart", () => {
  it("adds a variant and calculates server-side totals", () => {
    const result = addCartItem("cart-add-test", "cup-clay", 2);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.cart.itemCount).toBe(2);
    expect(result.cart.subtotalMinor).toBe(298000);
  });

  it("makes repeated adds with the same key idempotent", () => {
    const first = addCartItem("cart-idempotency-test", "tote-natural", 1, "repeat-key");
    const repeated = addCartItem("cart-idempotency-test", "tote-natural", 1, "repeat-key");
    expect(first.ok).toBe(true);
    expect(repeated.ok).toBe(true);
    if (!repeated.ok) return;
    expect(repeated.cart.itemCount).toBe(1);
  });

  it("rejects quantities above stock", () => {
    expect(addCartItem("cart-stock-test", "cup-clay", 9)).toEqual({
      ok: false,
      message: "Only 8 units are available.",
    });
  });

  it("rejects unavailable variants", () => {
    expect(addCartItem("cart-unavailable-test", "cup-olive", 1)).toEqual({
      ok: false,
      message: "This variant is currently unavailable.",
    });
  });

  it("updates and removes cart lines", () => {
    addCartItem("cart-update-test", "throw-oat", 1);
    const updated = updateCartItem("cart-update-test", "throw-oat", 3);
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.cart.subtotalMinor).toBe(1047000);
    expect(removeCartItem("cart-update-test", "throw-oat").items).toHaveLength(0);
  });

  it("returns an empty summary for an unknown cart", () => {
    expect(getCart("cart-empty-test")).toMatchObject({
      items: [],
      itemCount: 0,
      subtotalMinor: 0,
    });
  });

  it("merges guest lines into a signed cart", () => {
    addCartItem("guest-cart-test", "cup-clay", 2);
    addCartItem("signed-cart-test", "throw-oat", 1);
    const merged = mergeGuestCart("guest-cart-test", "signed-cart-test");
    expect(merged.itemCount).toBe(3);
  });
});
