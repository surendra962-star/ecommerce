import { NextRequest } from "next/server";
import { maskEmail } from "@/modules/notifications/masking";
import { enqueueNotification } from "@/modules/notifications/notification-store";

const allowedTemplates = new Set([
  "order.confirmation",
  "payment.failed",
  "shipment.dispatched",
  "order.cancelled",
  "return.updated",
]);

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as {
    templateKey?: unknown;
    recipientEmail?: unknown;
    orderId?: unknown;
    idempotencyKey?: unknown;
  } | null;

  if (
    !body
    || typeof body.templateKey !== "string"
    || typeof body.recipientEmail !== "string"
    || typeof body.idempotencyKey !== "string"
  ) {
    return Response.json({ message: "Template, recipient email and idempotency key are required." }, { status: 400 });
  }
  if (!allowedTemplates.has(body.templateKey)) {
    return Response.json({ message: "Notification template is not approved for transactional delivery." }, { status: 422 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.recipientEmail)) {
    return Response.json({ message: "Recipient email is invalid." }, { status: 422 });
  }

  const job = enqueueNotification({
    templateKey: body.templateKey,
    channel: "email",
    category: "transactional",
    recipientMasked: maskEmail(body.recipientEmail),
    idempotencyKey: body.idempotencyKey,
  });
  return Response.json({
    id: job.id,
    status: job.status,
    attemptCount: job.attemptCount,
  }, { status: 201 });
}
