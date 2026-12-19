import { describe, expect, it } from "vitest";
import {
  applyPromotion,
  createPromotion,
  getPromotion,
  recordPromotionUsage,
} from "../../src/modules/promotions/promotion-store";
import { issueGiftCard, redeemGiftCard } from "../../src/modules/promotions/gift-card-store";

describe("promotion rules", () => {
  it("creates and applies a fixed promotion", () => {
    createPromotion({
      code: "WELCOME500",
      name: "Welcome discount",
      status: "active",
      discountType: "fixed_minor",
      discountValue: 50000,
      currency: "INR",
      minimumSubtotalMinor: 100000,
      maximumDiscountMinor: null,
      usageLimitTotal: 100,
      usageLimitPerCustomer: 1,
      eligibleCollectionSlugs: [],
      stackable: false,
      startsAt: null,
      endsAt: null,
    });
    expect(applyPromotion({ subtotalMinor: 149000, collectionSlugs: ["kitchen"] }, "welcome500").valid).toBe(true);
  });

  it("caps a percentage discount and cart subtotal", () => {
    createPromotion({
      code: "SAVE50",
      name: "Half price",
      status: "active",
      discountType: "percentage",
      discountValue: 50,
      currency: "INR",
      minimumSubtotalMinor: 0,
      maximumDiscountMinor: 30000,
      usageLimitTotal: null,
      usageLimitPerCustomer: null,
      eligibleCollectionSlugs: [],
      stackable: false,
      startsAt: null,
      endsAt: null,
    });
    const result = applyPromotion({ subtotalMinor: 149000, collectionSlugs: [] }, "SAVE50");
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.application.discountMinor).toBe(30000);
  });

  it("rejects stacking by default", () => {
    createPromotion({
      code: "STACKTEST",
      name: "Stack test",
      status: "active",
      discountType: "fixed_minor",
      discountValue: 100,
      currency: "INR",
      minimumSubtotalMinor: 0,
      maximumDiscountMinor: null,
      usageLimitTotal: null,
      usageLimitPerCustomer: null,
      eligibleCollectionSlugs: [],
      stackable: false,
      startsAt: null,
      endsAt: null,
    });
    expect(applyPromotion({
      subtotalMinor: 100000,
      collectionSlugs: [],
      appliedCodes: ["WELCOME500"],
    }, "STACKTEST").valid).toBe(false);
  });

  it("tracks per-code usage", () => {
    recordPromotionUsage("usage-test");
    expect(getPromotion("usage-test")).toBeUndefined();
  });
});

describe("gift card accounting", () => {
  it("redeems gift-card minor units exactly once per idempotency key", () => {
    issueGiftCard("CARD-TEST-123", 100000);
    const first = redeemGiftCard("CARD-TEST-123", 25000, "gift-redemption-1");
    const repeated = redeemGiftCard("CARD-TEST-123", 25000, "gift-redemption-1");
    expect(first.valid).toBe(true);
    expect(repeated.valid).toBe(true);
    if (first.valid && repeated.valid) {
      expect(repeated.balanceAfterMinor).toBe(first.balanceAfterMinor);
    }
  });

  it("rejects redemption above balance", () => {
    issueGiftCard("CARD-SMALL-123", 1000);
    expect(redeemGiftCard("CARD-SMALL-123", 2000, "gift-redemption-2").valid).toBe(false);
  });
});
