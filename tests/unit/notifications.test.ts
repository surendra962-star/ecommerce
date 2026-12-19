import { describe, expect, it } from "vitest";
import { maskEmail, maskPhone } from "../../src/modules/notifications/masking";
import {
  claimNotification,
  enqueueNotification,
  markNotificationFailed,
  markNotificationSent,
} from "../../src/modules/notifications/notification-store";
import { getEmailProvider } from "../../src/modules/notifications/email-provider";

describe("notification privacy", () => {
  it("masks email recipients", () => {
    expect(maskEmail("customer@example.com")).toBe("cu******@example.com");
  });

  it("masks phone recipients", () => {
    expect(maskPhone("9876543210")).toBe("***-***-3210");
  });
});

describe("notification queue", () => {
  it("deduplicates queued jobs by channel and idempotency key", () => {
    const first = enqueueNotification({
      templateKey: "order.confirmation",
      channel: "email",
      category: "transactional",
      recipientMasked: "cu******@example.com",
      idempotencyKey: "order-123",
    });
    const repeated = enqueueNotification({
      templateKey: "order.confirmation",
      channel: "email",
      category: "transactional",
      recipientMasked: "cu******@example.com",
      idempotencyKey: "order-123",
    });
    expect(repeated.id).toBe(first.id);
  });

  it("claims a ready job and marks it sent", () => {
    const job = enqueueNotification({
      templateKey: "shipment.dispatched",
      channel: "email",
      category: "transactional",
      recipientMasked: "sh******@example.com",
      idempotencyKey: "shipment-123",
    });
    expect(claimNotification(job.id).ok).toBe(true);
    expect(markNotificationSent(job.id)?.status).toBe("sent");
  });

  it("moves exhausted jobs to dead letter", () => {
    const job = enqueueNotification({
      templateKey: "payment.failed",
      channel: "email",
      category: "transactional",
      recipientMasked: "pa******@example.com",
      idempotencyKey: "payment-failed-123",
      maxAttempts: 1,
    });
    claimNotification(job.id);
    expect(markNotificationFailed(job.id, "provider unavailable")?.status).toBe("dead_letter");
  });

  it("reports an unconfigured email provider", async () => {
    const provider = getEmailProvider();
    await expect(provider.send({
      to: "customer@example.com",
      subject: "Test",
      text: "Test",
    })).rejects.toThrow("not configured");
  });
});
