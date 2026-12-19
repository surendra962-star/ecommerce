import { afterEach, describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { verifyRazorpaySignature, verifyWebhookSignature } from "../../server/providers.mjs";

describe("Razorpay provider signature verification", () => {
  afterEach(() => {
    delete process.env.RAZORPAY_KEY_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
  });

  it("verifies checkout signatures and rejects mismatched payloads", () => {
    process.env.RAZORPAY_KEY_SECRET = "test-secret";
    const signature = createHmac("sha256", "test-secret")
      .update("order_1|payment_1")
      .digest("hex");

    expect(verifyRazorpaySignature("order_1", "payment_1", signature)).toBe(true);
    expect(verifyRazorpaySignature("order_1", "payment_2", signature)).toBe(false);
  });

  it("verifies webhook signatures against the raw body", () => {
    process.env.RAZORPAY_WEBHOOK_SECRET = "webhook-secret";
    const body = Buffer.from('{"event":"payment.captured"}');
    const signature = createHmac("sha256", "webhook-secret").update(body).digest("hex");

    expect(verifyWebhookSignature(body, signature)).toBe(true);
    expect(verifyWebhookSignature(Buffer.from("{}"), signature)).toBe(false);
  });
});
