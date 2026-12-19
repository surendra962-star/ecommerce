import { NextRequest } from "next/server";
import { getRazorpayAdapter } from "@/modules/payments/razorpay";
import { processVerifiedEvent } from "@/modules/payments/payment-store";
import type { PaymentStatus } from "@/modules/payments/types";
import { checkRateLimit, getClientIdentifier } from "@/modules/security/rate-limit";

export async function POST(request: NextRequest) {
  const rateLimit = checkRateLimit(`razorpay-webhook:${getClientIdentifier(request)}`, 120, 60_000);
  if (!rateLimit.allowed) {
    return Response.json(
      { message: "Webhook rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature") ?? "";
  const adapter = getRazorpayAdapter();

  if (!adapter.verifyWebhookSignature(rawBody, signature)) {
    return Response.json({ message: "Webhook signature verification failed." }, { status: 401 });
  }

  let payload: {
    event?: unknown;
    payload?: {
      payment?: { entity?: { id?: unknown; notes?: { checkoutId?: unknown } } };
      refund?: { entity?: { id?: unknown; payment_id?: unknown; notes?: { checkoutId?: unknown } } };
    };
  };
  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    return Response.json({ message: "Webhook body is not valid JSON." }, { status: 400 });
  }
  const eventId = request.headers.get("x-razorpay-event-id") ?? "";
  if (!eventId || typeof payload.event !== "string") {
    return Response.json({ message: "Webhook event identity is missing." }, { status: 400 });
  }

  const eventType = payload.event;
  const paymentEntity = payload.payload?.payment?.entity;
  const refundEntity = payload.payload?.refund?.entity;
  const checkoutId = typeof paymentEntity?.notes?.checkoutId === "string"
    ? paymentEntity.notes.checkoutId
    : typeof refundEntity?.notes?.checkoutId === "string"
      ? refundEntity.notes.checkoutId
      : "";

  let status: PaymentStatus = "pending";
  if (eventType.includes("captured")) status = "captured";
  else if (eventType.includes("failed")) status = "failed";
  else if (eventType.includes("refunded")) status = "refunded";

  if (!checkoutId) {
    return Response.json({ message: "Webhook contains no checkout reference." }, { status: 422 });
  }

  const providerPaymentId = typeof paymentEntity?.id === "string"
    ? paymentEntity.id
    : typeof refundEntity?.payment_id === "string"
      ? refundEntity.payment_id
      : undefined;

  const result = processVerifiedEvent(eventId, eventType, checkoutId, status, providerPaymentId);
  return Response.json({ received: true, duplicate: result.duplicate, status: result.status });
}
