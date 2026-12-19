import { NextRequest } from "next/server";
import {
  addWishlistItem,
  getWishlist,
  removeWishlistItem,
} from "@/modules/wishlist/wishlist-store";
import { WISHLIST_COOKIE, getOpaqueWishlistId } from "@/modules/wishlist/opaque-wishlist";

function withWishlistCookie(response: Response, wishlistId: string): Response {
  response.headers.set(
    "Set-Cookie",
    `${WISHLIST_COOKIE}=${encodeURIComponent(wishlistId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${180 * 24 * 60 * 60}`,
  );
  return response;
}

export async function GET() {
  const wishlistId = await getOpaqueWishlistId();
  return withWishlistCookie(Response.json(getWishlist(wishlistId)), wishlistId);
}

export async function POST(request: NextRequest) {
  const wishlistId = await getOpaqueWishlistId();
  const body = await request.json().catch(() => null) as { productSlug?: unknown } | null;
  if (!body || typeof body.productSlug !== "string") {
    return Response.json({ message: "A product slug is required." }, { status: 400 });
  }
  try {
    return withWishlistCookie(Response.json(addWishlistItem(wishlistId, body.productSlug)), wishlistId);
  } catch (error) {
    return Response.json({
      message: error instanceof Error ? error.message : "Could not save this product.",
    }, { status: 422 });
  }
}

export async function DELETE(request: NextRequest) {
  const wishlistId = await getOpaqueWishlistId();
  const body = await request.json().catch(() => null) as { productSlug?: unknown } | null;
  if (!body || typeof body.productSlug !== "string") {
    return Response.json({ message: "A product slug is required." }, { status: 400 });
  }
  return withWishlistCookie(Response.json(removeWishlistItem(wishlistId, body.productSlug)), wishlistId);
}
