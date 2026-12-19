import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { RazorpayAdapter } from "../../src/modules/payments/razorpay";
import { processVerifiedEvent } from "../../src/modules/payments/payment-store";

describe("Razorpay signature verification", () => {
  it("verifies a valid checkout signature", () => {
    const adapter = new RazorpayAdapter("key", "checkout-secret", "webhook-secret");
    const signature = createHmac("sha256", "checkout-secret")
      .update("order_123|pay_123")
      .digest("hex");
    expect(adapter.verifyCheckoutSignature("order_123", "pay_123", signature)).toBe(true);
  });

  it("rejects an invalid checkout signature", () => {
    const adapter = new RazorpayAdapter("key", "checkout-secret", "webhook-secret");
    expect(adapter.verifyCheckoutSignature("order_123", "pay_123", "invalid")).toBe(false);
  });

  it("verifies a valid webhook signature", () => {
    const adapter = new RazorpayAdapter("key", "checkout-secret", "webhook-secret");
    const body = '{"event":"payment.captured"}';
    const signature = createHmac("sha256", "webhook-secret").update(body).digest("hex");
    expect(adapter.verifyWebhookSignature(body, signature)).toBe(true);
  });

  it("rejects missing provider configuration", () => {
    const adapter = new RazorpayAdapter(undefined, undefined, undefined);
    expect(adapter.isConfigured).toBe(false);
  });
});

describe("payment event idempotency", () => {
  it("processes a provider event once", () => {
    const first = processVerifiedEvent("evt-unique-1", "payment.captured", "checkout-1", "captured", "pay-1");
    const repeated = processVerifiedEvent("evt-unique-1", "payment.captured", "checkout-1", "captured", "pay-1");
    expect(first.duplicate).toBe(false);
    expect(repeated.duplicate).toBe(true);
  });

  it("records failed and refunded states", () => {
    expect(processVerifiedEvent("evt-failed-1", "payment.failed", "checkout-2", "failed", "pay-2").status).toBe("failed");
    expect(processVerifiedEvent("evt-refund-1", "refund.processed", "checkout-2", "refunded", "pay-2").status).toBe("refunded");
  });
});
