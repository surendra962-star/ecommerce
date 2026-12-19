import type { PromotionApplication, PromotionRule } from "./types";

export interface PromotionCart {
  subtotalMinor: number;
  collectionSlugs: string[];
  customerId?: string;
  appliedCodes?: string[];
}

const promotions = new Map<string, PromotionRule>();
const usageTotal = new Map<string, number>();
const usageCustomer = new Map<string, number>();

export function createPromotion(rule: PromotionRule): PromotionRule {
  const code = rule.code.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,40}$/.test(code)) {
    throw new RangeError("Promotion codes must contain 3–40 letters, numbers, underscores or hyphens.");
  }
  if (!Number.isSafeInteger(rule.discountValue) || rule.discountValue < 1) {
    throw new RangeError("Promotion discount value is invalid.");
  }
  if (rule.discountType === "percentage" && rule.discountValue > 100) {
    throw new RangeError("Percentage discounts cannot exceed 100.");
  }
  const stored = { ...rule, code };
  promotions.set(code, stored);
  return stored;
}

export function getPromotion(code: string): PromotionRule | undefined {
  return promotions.get(code.trim().toUpperCase());
}

export function applyPromotion(
  cart: PromotionCart,
  code: string,
  now = Date.now(),
): { valid: true; application: PromotionApplication } | { valid: false; message: string } {
  const normalizedCode = code.trim().toUpperCase();
  const rule = promotions.get(normalizedCode);
  if (!rule) return { valid: false, message: "Promotion code was not found." };
  if (rule.status !== "active") return { valid: false, message: "Promotion code is not active." };
  if (rule.startsAt !== null && now < rule.startsAt) return { valid: false, message: "Promotion code is not active yet." };
  if (rule.endsAt !== null && now > rule.endsAt) return { valid: false, message: "Promotion code has expired." };
  if (cart.subtotalMinor < rule.minimumSubtotalMinor) {
    return { valid: false, message: "The cart does not meet the promotion minimum." };
  }
  if (
    rule.eligibleCollectionSlugs.length > 0
    && !rule.eligibleCollectionSlugs.some((slug) => cart.collectionSlugs.includes(slug))
  ) {
    return { valid: false, message: "The cart is not eligible for this promotion." };
  }
  if (!rule.stackable && (cart.appliedCodes?.length ?? 0) > 0) {
    return { valid: false, message: "This promotion cannot be combined with another code." };
  }
  if (cart.appliedCodes?.includes(normalizedCode)) {
    return { valid: false, message: "This promotion is already applied." };
  }

  const totalUsed = usageTotal.get(normalizedCode) ?? 0;
  if (rule.usageLimitTotal !== null && totalUsed >= rule.usageLimitTotal) {
    return { valid: false, message: "Promotion usage limit has been reached." };
  }
  if (rule.usageLimitPerCustomer !== null && cart.customerId) {
    const customerUsed = usageCustomer.get(`${normalizedCode}:${cart.customerId}`) ?? 0;
    if (customerUsed >= rule.usageLimitPerCustomer) {
      return { valid: false, message: "You have reached this promotion's usage limit." };
    }
  }

  const discountMinor = rule.discountType === "percentage"
    ? Math.floor(cart.subtotalMinor * rule.discountValue / 100)
    : rule.discountValue;
  const capped = rule.maximumDiscountMinor === null
    ? discountMinor
    : Math.min(discountMinor, rule.maximumDiscountMinor);
  const finalDiscount = Math.min(capped, cart.subtotalMinor);
  if (finalDiscount < 1) return { valid: false, message: "No discount is applicable." };
  return {
    valid: true,
    application: { code: normalizedCode, discountMinor: finalDiscount, currency: "INR" },
  };
}

export function recordPromotionUsage(code: string, customerId?: string): void {
  const normalizedCode = code.trim().toUpperCase();
  usageTotal.set(normalizedCode, (usageTotal.get(normalizedCode) ?? 0) + 1);
  if (customerId) {
    const key = `${normalizedCode}:${customerId}`;
    usageCustomer.set(key, (usageCustomer.get(key) ?? 0) + 1);
  }
}
