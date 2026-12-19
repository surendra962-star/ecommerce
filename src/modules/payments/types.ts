export type PaymentStatus =
  | "not_configured"
  | "pending"
  | "authorized"
  | "captured"
  | "failed"
  | "refunded"
  | "cancelled";

export interface PaymentOrder {
  provider: "razorpay";
  providerOrderId: string;
  amountMinor: number;
  currency: "INR";
  keyId: string;
}

export interface PaymentProviderAdapter {
  createOrder(checkoutId: string, amountMinor: number): Promise<PaymentOrder>;
  verifyCheckoutSignature(
    providerOrderId: string,
    providerPaymentId: string,
    signature: string,
  ): boolean;
  verifyWebhookSignature(rawBody: string, signature: string): boolean;
}
