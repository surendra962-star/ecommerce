import { NextRequest } from "next/server";
import { getRazorpayAdapter } from "@/modules/payments/razorpay";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as {
    checkoutId?: unknown;
    providerOrderId?: unknown;
    providerPaymentId?: unknown;
    signature?: unknown;
  } | null;

  if (
    !body
    || typeof body.checkoutId !== "string"
    || typeof body.providerOrderId !== "string"
    || typeof body.providerPaymentId !== "string"
    || typeof body.signature !== "string"
  ) {
    return Response.json({ message: "Complete payment verification fields are required." }, { status: 400 });
  }

  const adapter = getRazorpayAdapter();
  if (!adapter.verifyCheckoutSignature(body.providerOrderId, body.providerPaymentId, body.signature)) {
    return Response.json({ message: "Payment signature verification failed." }, { status: 401 });
  }

  return Response.json({
    verified: true,
    status: "authorized",
    checkoutId: body.checkoutId,
  });
}
