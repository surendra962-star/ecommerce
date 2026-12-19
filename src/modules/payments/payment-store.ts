import type { PaymentStatus } from "./types";

interface PaymentAttempt {
  checkoutId: string;
  status: PaymentStatus;
  providerOrderId?: string;
  providerPaymentId?: string;
  amountMinor: number;
  currency: "INR";
  updatedAt: string;
}

const attempts = new Map<string, PaymentAttempt>();
const providerEvents = new Map<string, { eventType: string; processedAt: string }>();

export function getPaymentAttempt(checkoutId: string): PaymentAttempt | undefined {
  return attempts.get(checkoutId);
}

export function createNotConfiguredAttempt(
  checkoutId: string,
  amountMinor: number,
): PaymentAttempt {
  const attempt = attempts.get(checkoutId);
  if (attempt) return attempt;
  const created: PaymentAttempt = {
    checkoutId,
    status: "not_configured",
    amountMinor,
    currency: "INR",
    updatedAt: new Date().toISOString(),
  };
  attempts.set(checkoutId, created);
  return created;
}

export function setPendingAttempt(
  checkoutId: string,
  providerOrderId: string,
  amountMinor: number,
): PaymentAttempt {
  const current = attempts.get(checkoutId);
  const updated: PaymentAttempt = {
    checkoutId,
    status: "pending",
    providerOrderId,
    providerPaymentId: current?.providerPaymentId,
    amountMinor,
    currency: "INR",
    updatedAt: new Date().toISOString(),
  };
  attempts.set(checkoutId, updated);
  return updated;
}

export function processVerifiedEvent(
  providerEventId: string,
  eventType: string,
  checkoutId: string,
  status: PaymentStatus,
  providerPaymentId?: string,
): { duplicate: boolean; status: PaymentStatus } {
  if (providerEvents.has(`${providerEventId}:${eventType}`)) {
    return { duplicate: true, status: attempts.get(checkoutId)?.status ?? "not_configured" };
  }

  providerEvents.set(`${providerEventId}:${eventType}`, {
    eventType,
    processedAt: new Date().toISOString(),
  });
  const current = attempts.get(checkoutId);
  attempts.set(checkoutId, {
    checkoutId,
    status,
    providerOrderId: current?.providerOrderId,
    providerPaymentId,
    amountMinor: current?.amountMinor ?? 0,
    currency: "INR",
    updatedAt: new Date().toISOString(),
  });
  return { duplicate: false, status };
}
