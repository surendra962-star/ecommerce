import crypto from "node:crypto";
import { sendCustomerEmail, sendOrderEmail } from "./providers.mjs";
import { customerEventByStatus, fulfilmentLabels } from "./order-machine.mjs";

function publicBaseUrl() {
  return process.env.PUBLIC_APP_URL || process.env.CLIENT_ORIGIN || "http://localhost:3000";
}

export function insertNotification(db, { audience, eventType, orderId, email, title, body, channel = "in_app", status = "pending" }) {
  const id = crypto.randomBytes(12).toString("hex");
  const timestamp = new Date().toISOString();
  db.prepare(`
    INSERT INTO notifications (id, audience, event_type, order_id, email, title, body, channel, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, audience, eventType, orderId || null, email || "", title, body, channel, status, timestamp);
  return id;
}

export async function notifyOrderEvent(db, order, status = order.status) {
  const eventType = customerEventByStatus[status] || "order_updated";
  const label = fulfilmentLabels[status] || status;
  const title = `Order ${order.orderNumber}: ${label}`;
  const body = `Friend’s Bakery order ${order.orderNumber} is now ${label.toLowerCase()}.`;
  insertNotification(db, {
    audience: "admin",
    eventType,
    orderId: order.id,
    title,
    body,
    channel: "in_app",
    status: "pending",
  });
  const customerEmail = order.user?.email || order.guestEmail;
  if (!customerEmail) return { emailSent: false };
  insertNotification(db, {
    audience: "customer",
    eventType,
    orderId: order.id,
    email: customerEmail,
    title,
    body,
    channel: "email",
    status: "pending",
  });
  try {
    if (status === "paid" || (status === "processing" && order.paymentMethod === "cod")) {
      await sendOrderEmail({
        to: customerEmail,
        orderNumber: order.orderNumber,
        totalMinor: order.totalMinor,
        currency: order.currency,
      });
    } else {
      await sendCustomerEmail({
        to: customerEmail,
        subject: title,
        message: `${body}${order.trackingNumber ? ` Tracking: ${order.courierName} ${order.trackingNumber}.` : ""}`,
        actionUrl: `${publicBaseUrl()}/orders/${order.id}`,
        actionLabel: "View order",
      });
    }
    db.prepare("UPDATE notifications SET status = 'sent', sent_at = ? WHERE order_id = ? AND audience = 'customer' AND event_type = ? AND status = 'pending'")
      .run(new Date().toISOString(), order.id, eventType);
    return { emailSent: true };
  } catch (error) {
    db.prepare("UPDATE notifications SET status = 'failed' WHERE order_id = ? AND audience = 'customer' AND event_type = ? AND status = 'pending'")
      .run(order.id, eventType);
    console.error(`Order notification failed for ${order.orderNumber}:`, error.message);
    return { emailSent: false };
  }
}

export function listAdminNotifications(db, { unreadOnly = false } = {}) {
  const sql = unreadOnly
    ? "SELECT * FROM notifications WHERE audience = 'admin' AND status != 'read' ORDER BY created_at DESC LIMIT 100"
    : "SELECT * FROM notifications WHERE audience = 'admin' ORDER BY created_at DESC LIMIT 100";
  return db.prepare(sql).all().map((row) => ({
    id: row.id,
    eventType: row.event_type,
    orderId: row.order_id,
    title: row.title,
    body: row.body,
    status: row.status,
    createdAt: row.created_at,
    readAt: row.read_at,
  }));
}
