import { NextRequest } from "next/server";
import { mergeGuestWishlist } from "@/modules/wishlist/wishlist-store";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as {
    guestWishlistId?: unknown;
    signedWishlistId?: unknown;
  } | null;
  if (!body || typeof body.guestWishlistId !== "string" || typeof body.signedWishlistId !== "string") {
    return Response.json({ message: "Both wishlist IDs are required." }, { status: 400 });
  }
  return Response.json(mergeGuestWishlist(body.guestWishlistId, body.signedWishlistId));
}
