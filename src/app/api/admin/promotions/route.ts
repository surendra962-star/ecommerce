import { NextRequest } from "next/server";
import { guardAdmin } from "@/modules/admin/guard";
import { createPromotion } from "@/modules/promotions/promotion-store";
import type { PromotionRule } from "@/modules/promotions/types";

export async function POST(request: NextRequest) {
  const guard = await guardAdmin("promotions:write");
  if (!guard.allowed) return Response.json({ message: guard.message }, { status: guard.status });

  const body = await request.json().catch(() => null) as Partial<PromotionRule> | null;
  if (
    !body
    || typeof body.code !== "string"
    || typeof body.name !== "string"
    || typeof body.discountType !== "string"
  ) {
    return Response.json({ message: "Code, name and discount type are required." }, { status: 400 });
  }
  try {
    const rule = createPromotion({
      code: body.code,
      name: body.name,
      status: body.status ?? "draft",
      discountType: body.discountType,
      discountValue: body.discountValue ?? 0,
      currency: "INR",
      minimumSubtotalMinor: body.minimumSubtotalMinor ?? 0,
      maximumDiscountMinor: body.maximumDiscountMinor ?? null,
      usageLimitTotal: body.usageLimitTotal ?? null,
      usageLimitPerCustomer: body.usageLimitPerCustomer ?? null,
      eligibleCollectionSlugs: body.eligibleCollectionSlugs ?? [],
      stackable: body.stackable ?? false,
      startsAt: body.startsAt ?? null,
      endsAt: body.endsAt ?? null,
    });
    return Response.json(rule, { status: 201 });
  } catch (error) {
    return Response.json({
      message: error instanceof Error ? error.message : "Invalid promotion rule.",
    }, { status: 422 });
  }
}
