import { createHmac, timingSafeEqual } from "node:crypto";
import type { PaymentOrder, PaymentProviderAdapter } from "./types";

function hmac(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}

function signaturesMatch(expected: string, supplied: string): boolean {
  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(supplied);
  return expectedBuffer.length === suppliedBuffer.length
    && timingSafeEqual(expectedBuffer, suppliedBuffer);
}

export class RazorpayAdapter implements PaymentProviderAdapter {
  constructor(
    private readonly keyId: string | undefined,
    private readonly keySecret: string | undefined,
    private readonly webhookSecret: string | undefined,
  ) {}

  get isConfigured(): boolean {
    return Boolean(this.keyId && this.keySecret);
  }

  async createOrder(checkoutId: string, amountMinor: number): Promise<PaymentOrder> {
    if (!this.isConfigured) {
      throw new Error("Razorpay merchant credentials are not configured.");
    }
    if (!Number.isSafeInteger(amountMinor) || amountMinor < 1) {
      throw new RangeError("Payment amount must be a positive integer in paise.");
    }

    const credentials = Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64");
    const response = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountMinor,
        currency: "INR",
        receipt: checkoutId,
        notes: { checkoutId },
      }),
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error("Razorpay rejected the server-side payment order request.");
    }
    const result = await response.json() as { id?: unknown; amount?: unknown; currency?: unknown };
    if (typeof result.id !== "string") {
      throw new Error("Razorpay returned an invalid payment order.");
    }

    return {
      provider: "razorpay",
      providerOrderId: result.id,
      amountMinor: typeof result.amount === "number" ? result.amount : amountMinor,
      currency: result.currency === "INR" ? "INR" : "INR",
      keyId: this.keyId!,
    };
  }

  verifyCheckoutSignature(
    providerOrderId: string,
    providerPaymentId: string,
    signature: string,
  ): boolean {
    if (!this.keySecret) return false;
    const expected = hmac(this.keySecret, `${providerOrderId}|${providerPaymentId}`);
    return signaturesMatch(expected, signature);
  }

  verifyWebhookSignature(rawBody: string, signature: string): boolean {
    if (!this.webhookSecret) return false;
    const expected = hmac(this.webhookSecret, rawBody);
    return signaturesMatch(expected, signature);
  }
}

export function getRazorpayAdapter(): RazorpayAdapter {
  return new RazorpayAdapter(
    process.env.RAZORPAY_KEY_ID,
    process.env.RAZORPAY_KEY_SECRET,
    process.env.RAZORPAY_WEBHOOK_SECRET,
  );
}
