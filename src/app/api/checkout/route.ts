import { NextRequest } from "next/server";
import { getOpaqueCartId } from "@/modules/cart/opaque-cart";
import { createCheckoutSnapshot } from "@/modules/checkout/checkout-store";
import { validateDelivery } from "@/modules/checkout/validation";
import { checkRateLimit, getClientIdentifier } from "@/modules/security/rate-limit";

export async function POST(request: NextRequest) {
  const rateLimit = checkRateLimit(`checkout:${getClientIdentifier(request)}`, 10, 60_000);
  if (!rateLimit.allowed) {
    return Response.json(
      { message: "Too many checkout requests. Please retry later." },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      },
    );
  }
  const cartId = await getOpaqueCartId();
  const body = await request.json().catch(() => null) as { delivery?: unknown } | null;
  if (!body) return Response.json({ message: "Delivery details are required." }, { status: 400 });

  const delivery = validateDelivery(body.delivery);
  if (!delivery.valid) return Response.json({ message: delivery.message }, { status: 422 });

  const idempotencyKey = request.headers.get("Idempotency-Key")?.slice(0, 100) ?? undefined;
  const result = createCheckoutSnapshot(cartId, delivery.value, idempotencyKey);
  if (!result.ok) return Response.json({ message: result.message }, { status: 422 });

  return Response.json(result.snapshot, { status: 201 });
}
