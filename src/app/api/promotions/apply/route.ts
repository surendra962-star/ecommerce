import { NextRequest } from "next/server";
import { getOpaqueCartId } from "@/modules/cart/opaque-cart";
import { getCart } from "@/modules/cart/cart-store";
import { applyPromotion } from "@/modules/promotions/promotion-store";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as { code?: unknown; appliedCodes?: unknown } | null;
  if (!body || typeof body.code !== "string") {
    return Response.json({ message: "A promotion code is required." }, { status: 400 });
  }
  const cartId = await getOpaqueCartId();
  const cart = getCart(cartId);
  if (cart.items.length === 0) {
    return Response.json({ message: "Add an item before applying a promotion." }, { status: 422 });
  }

  const result = applyPromotion(
    {
      subtotalMinor: cart.subtotalMinor,
      collectionSlugs: [],
      appliedCodes: Array.isArray(body.appliedCodes)
        ? body.appliedCodes.filter((code): code is string => typeof code === "string")
        : [],
    },
    body.code,
  );
  if (!result.valid) return Response.json({ message: result.message }, { status: 422 });
  return Response.json(result.application);
}
