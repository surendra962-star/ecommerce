import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";

export const WISHLIST_COOKIE = "common_goods_wishlist";

export async function getOpaqueWishlistId(): Promise<string> {
  const store = await cookies();
  return store.get(WISHLIST_COOKIE)?.value ?? randomUUID();
}
