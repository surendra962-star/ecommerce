import { NextRequest } from "next/server";
import { getCheckoutSnapshot } from "@/modules/checkout/checkout-store";
import { getRazorpayAdapter } from "@/modules/payments/razorpay";
import { createNotConfiguredAttempt, setPendingAttempt } from "@/modules/payments/payment-store";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as { checkoutId?: unknown } | null;
  if (!body || typeof body.checkoutId !== "string") {
    return Response.json({ message: "A checkout ID is required." }, { status: 400 });
  }

  const snapshot = getCheckoutSnapshot(body.checkoutId);
  if (!snapshot) return Response.json({ message: "Checkout snapshot not found." }, { status: 404 });
  if (Date.now() >= Date.parse(snapshot.reservationExpiresAt)) {
    return Response.json({ message: "The stock reservation has expired." }, { status: 409 });
  }

  const adapter = getRazorpayAdapter();
  if (!adapter.isConfigured) {
    const attempt = createNotConfiguredAttempt(snapshot.id, snapshot.subtotalMinor);
    return Response.json({
      enabled: false,
      status: attempt.status,
      message: "Razorpay merchant credentials are not configured.",
    }, { status: 503 });
  }

  try {
    const amountMinor = snapshot.totalMinor ?? snapshot.subtotalMinor;
    const order = await adapter.createOrder(snapshot.id, amountMinor);
    const attempt = setPendingAttempt(snapshot.id, order.providerOrderId, amountMinor);
    return Response.json({ enabled: true, order, status: attempt.status }, { status: 201 });
  } catch (error) {
    return Response.json({
      message: error instanceof Error ? error.message : "Could not create payment order.",
    }, { status: 503 });
  }
}
