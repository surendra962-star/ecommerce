export type PromotionStatus = "draft" | "active" | "paused" | "archived";
export type DiscountType = "percentage" | "fixed_minor";

export interface PromotionRule {
  code: string;
  name: string;
  status: PromotionStatus;
  discountType: DiscountType;
  discountValue: number;
  currency: "INR";
  minimumSubtotalMinor: number;
  maximumDiscountMinor: number | null;
  usageLimitTotal: number | null;
  usageLimitPerCustomer: number | null;
  eligibleCollectionSlugs: string[];
  stackable: boolean;
  startsAt: number | null;
  endsAt: number | null;
}

export interface PromotionApplication {
  code: string;
  discountMinor: number;
  currency: "INR";
}
