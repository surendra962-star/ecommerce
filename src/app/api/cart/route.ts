import { NextRequest } from "next/server";
import {
  addCartItem,
  getCart,
  removeCartItem,
  updateCartItem,
} from "@/modules/cart/cart-store";
import { CART_COOKIE, getOpaqueCartId } from "@/modules/cart/opaque-cart";

function withCartCookie(response: Response, cartId: string): Response {
  response.headers.set(
    "Set-Cookie",
    `${CART_COOKIE}=${encodeURIComponent(cartId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 24 * 60 * 60}`,
  );
  return response;
}

export async function GET() {
  const cartId = await getOpaqueCartId();
  return withCartCookie(Response.json(getCart(cartId)), cartId);
}

export async function POST(request: NextRequest) {
  const cartId = await getOpaqueCartId();
  const body = await request.json().catch(() => null) as { variantId?: unknown; quantity?: unknown } | null;
  if (!body || typeof body.variantId !== "string" || typeof body.quantity !== "number") {
    return Response.json({ message: "A variant ID and numeric quantity are required." }, { status: 400 });
  }

  const idempotencyKey = request.headers.get("Idempotency-Key")?.slice(0, 100) ?? undefined;
  const result = addCartItem(cartId, body.variantId, body.quantity, idempotencyKey);
  if (!result.ok) return Response.json({ message: result.message }, { status: 422 });
  return withCartCookie(Response.json(result.cart), cartId);
}

export async function PATCH(request: NextRequest) {
  const cartId = await getOpaqueCartId();
  const body = await request.json().catch(() => null) as { variantId?: unknown; quantity?: unknown } | null;
  if (!body || typeof body.variantId !== "string" || typeof body.quantity !== "number") {
    return Response.json({ message: "A variant ID and numeric quantity are required." }, { status: 400 });
  }
  const result = updateCartItem(cartId, body.variantId, body.quantity);
  if (!result.ok) return Response.json({ message: result.message }, { status: 422 });
  return withCartCookie(Response.json(result.cart), cartId);
}

export async function DELETE(request: NextRequest) {
  const cartId = await getOpaqueCartId();
  const body = await request.json().catch(() => null) as { variantId?: unknown } | null;
  if (!body || typeof body.variantId !== "string") {
    return Response.json({ message: "A variant ID is required." }, { status: 400 });
  }
  return withCartCookie(Response.json(removeCartItem(cartId, body.variantId)), cartId);
}
