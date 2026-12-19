import { describe, expect, it } from "vitest";
import { addCartItem } from "../../src/modules/cart/cart-store";
import { createCheckoutSnapshot } from "../../src/modules/checkout/checkout-store";
import { validateDelivery } from "../../src/modules/checkout/validation";
import type { DeliveryDetails } from "../../src/modules/checkout/types";

const validDelivery: DeliveryDetails = {
  fullName: "Anita Rao",
  email: "anita@example.com",
  phone: "9876543210",
  addressLine1: "18 Market Road",
  addressLine2: "",
  city: "Bengaluru",
  state: "Karnataka",
  postalCode: "560001",
  country: "India",
};

describe("checkout delivery validation", () => {
  it("accepts complete Indian delivery details", () => {
    expect(validateDelivery(validDelivery).valid).toBe(true);
  });

  it("rejects an invalid PIN code", () => {
    expect(validateDelivery({ ...validDelivery, postalCode: "123" }).valid).toBe(false);
  });

  it("rejects a malformed email", () => {
    expect(validateDelivery({ ...validDelivery, email: "not-an-email" }).valid).toBe(false);
  });

  it("rejects delivery outside India", () => {
    expect(validateDelivery({ ...validDelivery, country: "United States" })).toEqual({
      valid: false,
      message: "Checkout currently supports delivery within India only.",
    });
  });
});

describe("checkout snapshots", () => {
  it("creates an immutable snapshot and stock reservation", () => {
    addCartItem("checkout-valid-cart", "cup-clay", 2);
    const result = createCheckoutSnapshot("checkout-valid-cart", validDelivery);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.snapshot.subtotalMinor).toBe(298000);
    expect(result.snapshot.totalMinor).toBeNull();
    expect(result.snapshot.shippingStatus).toBe("rules_pending");
    expect(result.snapshot.taxStatus).toBe("rules_pending");
  });

  it("returns the same snapshot for a repeated idempotency key", () => {
    addCartItem("checkout-repeat-cart", "throw-oat", 1);
    const first = createCheckoutSnapshot("checkout-repeat-cart", validDelivery, "checkout-repeat-key");
    const repeated = createCheckoutSnapshot("checkout-repeat-cart", validDelivery, "checkout-repeat-key");
    expect(first.ok).toBe(true);
    expect(repeated.ok).toBe(true);
    if (!first.ok || !repeated.ok) return;
    expect(repeated.snapshot.id).toBe(first.snapshot.id);
  });

  it("blocks an empty cart", () => {
    expect(createCheckoutSnapshot("checkout-empty-cart", validDelivery)).toEqual({
      ok: false,
      message: "Your bag is empty.",
    });
  });
});
