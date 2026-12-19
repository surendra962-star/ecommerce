import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";

export const CART_COOKIE = "common_goods_cart";

export async function getOpaqueCartId(): Promise<string> {
  const store = await cookies();
  return store.get(CART_COOKIE)?.value ?? randomUUID();
}
