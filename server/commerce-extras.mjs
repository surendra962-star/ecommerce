import { z } from "zod";
import { insertNotification, notifyOrderEvent } from "./notifications.mjs";
import { sendCustomerEmail } from "./providers.mjs";
import { inventoryPlan } from "./inventory-planning.mjs";

export function registerCommerceExtras(app, { db, now, newId, requireAuth, orderFromRow }) {
  app.get("/api/customer/chat", requireAuth, (request, response) => {
    response.json({ messages: db.prepare("SELECT id, sender, message, created_at AS createdAt FROM support_chat_messages WHERE user_id = ? ORDER BY id LIMIT 500").all(request.user.id) });
  });
  app.post("/api/customer/chat", requireAuth, (request, response) => {
    const parsed = z.object({ message: z.string().trim().min(1).max(2000) }).safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ message: "Enter a message of up to 2,000 characters." });
    db.prepare("INSERT INTO support_chat_messages(user_id, sender, message, created_at) VALUES (?, 'customer', ?, ?)")
      .run(request.user.id, parsed.data.message, now());
    response.status(201).json({ sent: true });
  });
  app.get("/api/admin/support-chat", (_request, response) => {
    const threads = db.prepare(`SELECT m.id, m.user_id AS userId, m.sender, m.message, m.created_at AS createdAt, u.name
      FROM support_chat_messages m JOIN users u ON u.id = m.user_id ORDER BY m.id DESC LIMIT 1000`).all();
    response.json({ messages: threads.reverse() });
  });
  app.post("/api/admin/support-chat/:id", (request, response) => {
    const parsed = z.object({ message: z.string().trim().min(1).max(2000) }).safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ message: "Enter a reply of up to 2,000 characters." });
    if (!db.prepare("SELECT 1 FROM users WHERE id = ? AND role = 'customer'").get(request.params.id)) {
      return response.status(404).json({ message: "Customer not found." });
    }
    db.prepare("INSERT INTO support_chat_messages(user_id, sender, message, created_at) VALUES (?, 'admin', ?, ?)")
      .run(request.params.id, parsed.data.message, now());
    response.status(201).json({ sent: true });
  });
  app.get("/api/delivery/areas", (_request, response) => {
    const areas = db.prepare(`SELECT id, name, postal_codes AS postalCodes, center_lat AS latitude,
      center_lng AS longitude, radius_km AS radiusKm FROM delivery_zones
      WHERE active = 1 AND center_lat IS NOT NULL AND center_lng IS NOT NULL AND radius_km > 0`).all()
      .map((area) => ({ ...area, postalCodes: area.postalCodes.split(",").map((p) => p.trim()).filter(Boolean) }));
    response.json({ areas });
  });
  app.patch("/api/admin/delivery/areas/:id", (request, response) => {
    const parsed = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180),
      radiusKm: z.number().positive().max(500) }).safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ message: "Enter valid coordinates and a radius." });
    const result = db.prepare("UPDATE delivery_zones SET center_lat = ?, center_lng = ?, radius_km = ?, updated_at = ? WHERE id = ?")
      .run(parsed.data.latitude, parsed.data.longitude, parsed.data.radiusKm, now(), request.params.id);
    if (!result.changes) return response.status(404).json({ message: "Delivery zone not found." });
    response.json({ saved: true });
  });
  app.post("/api/newsletter", (request, response) => {
    const parsed = z.object({ email: z.string().trim().email().max(254), consent: z.literal(true) }).safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ message: "Enter a valid email and confirm your subscription." });
    db.prepare("INSERT OR IGNORE INTO newsletter_subscriptions(email, subscribed_at) VALUES (?, ?)").run(parsed.data.email.toLowerCase(), now());
    response.json({ message: "You are subscribed to bakery updates." });
  });
  app.post("/api/newsletter/unsubscribe", (request, response) => {
    const parsed = z.object({ email: z.string().trim().email().max(254) }).safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ message: "Enter a valid email." });
    db.prepare("DELETE FROM newsletter_subscriptions WHERE email = ? COLLATE NOCASE").run(parsed.data.email);
    db.prepare("UPDATE users SET marketing_consent = 0 WHERE email = ? COLLATE NOCASE").run(parsed.data.email);
    response.json({ message: "Your marketing subscription has been removed." });
  });
  app.get("/api/admin/promotion-audience", (_request, response) => {
    const count = db.prepare(`SELECT COUNT(*) AS count FROM (
      SELECT lower(email) FROM newsletter_subscriptions UNION SELECT lower(email) FROM users WHERE marketing_consent = 1 AND is_guest = 0
    )`).get().count;
    response.json({ count, emailConfigured: Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM_ADDRESS) });
  });
  app.post("/api/admin/promotions/announce", async (request, response) => {
    const parsed = z.object({ title: z.string().trim().min(3).max(120), message: z.string().trim().min(5).max(2000) }).safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ message: "Enter a title and message." });
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM_ADDRESS) return response.status(409).json({ message: "Configure email delivery before sending promotions." });
    const recipients = db.prepare(`SELECT lower(email) AS email FROM newsletter_subscriptions
      UNION SELECT lower(email) FROM users WHERE marketing_consent = 1 AND is_guest = 0`).all();
    let sent = 0; let failed = 0;
    for (const { email } of recipients) {
      const notificationId = insertNotification(db, { audience: "customer", eventType: "promotion", email,
        title: parsed.data.title, body: parsed.data.message, channel: "email", status: "pending" });
      try {
        await sendCustomerEmail({ to: email, subject: parsed.data.title, message: parsed.data.message,
          actionUrl: (process.env.PUBLIC_APP_URL || "http://localhost:3000") + "/#newsletter", actionLabel: "Manage subscriptions" });
        db.prepare("UPDATE notifications SET status = 'sent', sent_at = ? WHERE id = ?").run(now(), notificationId);
        sent++;
      } catch {
        db.prepare("UPDATE notifications SET status = 'failed' WHERE id = ?").run(notificationId);
        failed++;
      }
    }
    response.json({ sent, failed });
  });
  app.get("/api/customer/activity", requireAuth, (request, response) => {
    const reviews = db.prepare(`
      SELECT r.id, r.rating, r.title, r.body, r.moderation_status AS status, r.created_at AS createdAt,
        p.name AS productName, p.slug FROM reviews r JOIN products p ON p.id = r.product_id
      WHERE r.user_id = ? ORDER BY r.created_at DESC
    `).all(request.user.id);
    const requests = db.prepare(`
      SELECT r.id, r.type, r.reason, r.status, r.created_at AS createdAt, o.order_number AS orderNumber, o.id AS orderId
      FROM customer_requests r JOIN orders o ON o.id = r.order_id WHERE r.user_id = ?
      UNION ALL
      SELECT r.id, 'exchange', r.reason, r.status, r.created_at, o.order_number, o.id
      FROM exchange_requests r JOIN orders o ON o.id = r.order_id WHERE r.user_id = ?
      ORDER BY createdAt DESC
    `).all(request.user.id, request.user.id);
    const notifications = db.prepare(`
      SELECT n.id, n.title, n.body, n.created_at AS createdAt, n.order_id AS orderId
      FROM notifications n LEFT JOIN orders o ON o.id = n.order_id
      WHERE n.audience = 'customer' AND (o.user_id = ? OR (n.order_id IS NULL AND n.email = ? COLLATE NOCASE))
      ORDER BY n.created_at DESC LIMIT 100
    `).all(request.user.id, request.user.email);
    response.json({ reviews, requests, notifications });
  });
  app.post("/api/orders/:id/exchange", requireAuth, (request, response) => {
    const parsed = z.object({ reason: z.string().trim().min(5).max(1000) }).safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ message: "Explain the exchange request in at least 5 characters." });
    const order = db.prepare("SELECT * FROM orders WHERE id = ? AND user_id = ?").get(request.params.id, request.user.id);
    if (!order || order.status !== "delivered") return response.status(409).json({ message: "Exchange requests are available for delivered orders." });
    const existing = db.prepare("SELECT id FROM exchange_requests WHERE order_id = ? AND status IN ('submitted','under_review','approved')").get(order.id);
    if (existing) return response.status(409).json({ message: "An exchange request is already open." });
    const timestamp = now();
    db.prepare("INSERT INTO exchange_requests(id, order_id, user_id, reason, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run(newId(), order.id, request.user.id, parsed.data.reason, timestamp, timestamp);
    response.status(201).json({ message: "Exchange request submitted for store review." });
  });
  // These routes are registered after the existing admin middleware.
  app.get("/api/admin/brands", (_request, response) => {
    const brands = db.prepare(`
      SELECT name, (SELECT COUNT(*) FROM products p WHERE p.brand = b.name COLLATE NOCASE) AS products
      FROM catalogue_brands b ORDER BY name
    `).all();
    response.json({ brands });
  });
  app.post("/api/admin/brands", (request, response) => {
    const parsed = z.object({ name: z.string().trim().min(1).max(100) }).safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ message: "Enter a brand name." });
    db.prepare("INSERT OR IGNORE INTO catalogue_brands(name) VALUES (?)").run(parsed.data.name);
    response.json({ name: parsed.data.name });
  });
  app.patch("/api/admin/brands/:name", (request, response) => {
    const parsed = z.object({ name: z.string().trim().min(1).max(100) }).safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ message: "Enter a brand name." });
    const old = db.prepare("SELECT name FROM catalogue_brands WHERE name = ? COLLATE NOCASE").get(request.params.name);
    if (!old) return response.status(404).json({ message: "Brand not found." });
    if (db.prepare("SELECT 1 FROM catalogue_brands WHERE name = ? COLLATE NOCASE").get(parsed.data.name) && old.name.toLowerCase() !== parsed.data.name.toLowerCase()) {
      return response.status(409).json({ message: "That brand already exists." });
    }
    db.transaction(() => {
      db.prepare("UPDATE products SET brand = ?, updated_at = ? WHERE brand = ? COLLATE NOCASE").run(parsed.data.name, now(), old.name);
      db.prepare("UPDATE catalogue_brands SET name = ? WHERE name = ? COLLATE NOCASE").run(parsed.data.name, old.name);
    })();
    response.json({ name: parsed.data.name });
  });
  app.delete("/api/admin/brands/:name", (request, response) => {
    if (db.prepare("SELECT 1 FROM products WHERE brand = ? COLLATE NOCASE LIMIT 1").get(request.params.name)) {
      return response.status(409).json({ message: "Move products to another brand before deleting this brand." });
    }
    db.prepare("DELETE FROM catalogue_brands WHERE name = ? COLLATE NOCASE").run(request.params.name);
    response.json({ deleted: true });
  });
  app.patch("/api/admin/customers/:id/profile", (request, response) => {
    const parsed = z.object({ name: z.string().trim().min(2).max(120), phone: z.string().trim().max(20) }).safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ message: "Enter a valid name and phone." });
    const result = db.prepare("UPDATE users SET name = ?, phone = ?, updated_at = ? WHERE id = ? AND role = 'customer'")
      .run(parsed.data.name, parsed.data.phone, now(), request.params.id);
    if (!result.changes) return response.status(404).json({ message: "Customer not found." });
    response.json({ customer: { id: request.params.id, ...parsed.data } });
  });
  app.get("/api/admin/commerce-reports", (request, response) => {
    const period = ["day", "week", "month", "year"].includes(request.query.period) ? request.query.period : "month";
    const formats = { day: "%Y-%m-%d", week: "%Y-W%W", month: "%Y-%m", year: "%Y" };
    const rows = db.prepare(`
      SELECT strftime(?, created_at, '+5 hours', '+30 minutes') AS period,
        COUNT(*) AS orders, SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled,
        SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS delivered,
        SUM(CASE WHEN payment_method = 'cod' AND payment_status = 'paid' THEN total_minor ELSE 0 END) AS collectedMinor,
        SUM(CASE WHEN payment_method = 'cod' AND payment_status = 'pending' AND status != 'cancelled' THEN 1 ELSE 0 END) AS codPending
      FROM orders GROUP BY period ORDER BY period DESC LIMIT 366
    `).all(formats[period]);
    const bestSellers = db.prepare(`
      SELECT oi.name, SUM(oi.quantity) AS units, SUM(oi.quantity * oi.unit_price_minor) AS valueMinor
      FROM order_items oi JOIN orders o ON o.id = oi.order_id
      WHERE o.status = 'delivered' GROUP BY oi.product_id, oi.name ORDER BY units DESC LIMIT 20
    `).all();
    const inventory = db.prepare(`
      SELECT id, name, stock_quantity AS quantity FROM products WHERE publication_status != 'archived'
      UNION ALL SELECT v.id, p.name || ' · ' || v.label, v.stock_quantity
      FROM product_variants v JOIN products p ON p.id = v.product_id WHERE p.publication_status != 'archived'
      ORDER BY quantity, name
    `).all();
    const adjustments = db.prepare(`
      SELECT a.id, p.name, a.variant_id AS variantId, a.previous_quantity AS previousQuantity,
        a.new_quantity AS newQuantity, a.created_at AS createdAt
      FROM stock_adjustments a LEFT JOIN products p ON p.id = a.product_id ORDER BY a.id DESC LIMIT 100
    `).all();
    const exchanges = db.prepare(`
      SELECT e.id, e.reason, e.status, e.created_at AS createdAt, o.order_number AS orderNumber
      FROM exchange_requests e JOIN orders o ON o.id = e.order_id ORDER BY e.created_at DESC LIMIT 100
    `).all();
    const customers = db.prepare(`
      SELECT u.name, COUNT(o.id) AS orders, COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.total_minor ELSE 0 END), 0) AS collectedMinor
      FROM users u JOIN orders o ON o.user_id = u.id GROUP BY u.id ORDER BY orders DESC LIMIT 100
    `).all();
    const inventorySettings = db.prepare("SELECT value_json FROM store_settings WHERE key = 'inventory'").get();
    let lowStockThreshold = 5;
    try { lowStockThreshold = JSON.parse(inventorySettings?.value_json || "{}").lowStockThreshold ?? 5; } catch { /* use default */ }
    const replenishment = inventoryPlan(db, now(), lowStockThreshold);
    const orders = db.prepare(`
      SELECT order_number AS orderNumber, status, payment_method AS paymentMethod,
        payment_status AS paymentStatus, total_minor AS totalMinor, created_at AS createdAt
      FROM orders ORDER BY created_at DESC LIMIT 1000
    `).all();
    if (request.query.format === "csv") {
      const reports = {
        sales: [["Period", "Orders", "Cancelled", "Delivered", "COD collected INR", "COD pending"],
          rows.map((r) => [r.period, r.orders, r.cancelled, r.delivered, (r.collectedMinor / 100).toFixed(2), r.codPending])],
        orders: [["Order", "Status", "Payment method", "Payment status", "Total INR", "Created"],
          orders.map((r) => [r.orderNumber, r.status, r.paymentMethod, r.paymentStatus, (r.totalMinor / 100).toFixed(2), r.createdAt])],
        replenishment: [["Product", "Stock", "Delivered units in 30 days", "Target stock", "Suggested replenishment"],
          replenishment.map((r) => [r.name, r.stock, r.units30Days, r.target, r.suggested])],
        inventory: [["Product", "Quantity"], inventory.map((r) => [r.name, r.quantity])],
        adjustments: [["Product", "Variant", "Previous quantity", "New quantity", "Created"],
          adjustments.map((r) => [r.name, r.variantId, r.previousQuantity, r.newQuantity, r.createdAt])],
        customers: [["Customer", "Orders", "Collected INR"], customers.map((r) => [r.name, r.orders, (r.collectedMinor / 100).toFixed(2)])],
        bestSellers: [["Product", "Units", "Value INR"], bestSellers.map((r) => [r.name, r.units, (r.valueMinor / 100).toFixed(2)])],
        exchanges: [["Order", "Reason", "Status", "Created"], exchanges.map((r) => [r.orderNumber, r.reason, r.status, r.createdAt])],
      };
      const kind = Object.hasOwn(reports, request.query.kind) ? request.query.kind : "sales";
      const [headers, records] = reports[kind];
      const cell = (value) => '"' + String(value ?? "").replaceAll('"', '""') + '"';
      const csv = [headers, ...records].map((row) => row.map(cell).join(",")).join("\n");
      response.type("text/csv").attachment(`${kind}-${period}.csv`).send(csv);
      return;
    }
    response.json({ period, rows, bestSellers, inventory, adjustments, exchanges, customers, orders, replenishment });
  });
  app.patch("/api/admin/exchanges/:id", (request, response) => {
    const parsed = z.object({ status: z.enum(["under_review", "approved", "rejected", "resolved"]) }).safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ message: "Choose a valid exchange status." });
    const result = db.prepare("UPDATE exchange_requests SET status = ?, updated_at = ? WHERE id = ?").run(parsed.data.status, now(), request.params.id);
    if (!result.changes) return response.status(404).json({ message: "Exchange request not found." });
    response.json({ status: parsed.data.status });
  });
  app.patch("/api/admin/orders/:id/delivery", async (request, response) => {
    const parsed = z.object({
      outcome: z.enum(["failed", "out_for_delivery"]),
      note: z.string().trim().max(500).default(""),
      agent: z.string().trim().max(120).default(""),
      phone: z.string().trim().max(20).default(""),
    }).safeParse(request.body);
    if (!parsed.success || (parsed.data.outcome === "failed" && parsed.data.note.length < 5)) {
      return response.status(400).json({ message: "Provide a delivery outcome and a reason for failed delivery." });
    }
    const { outcome, note, agent, phone } = parsed.data;
    const result = db.prepare(`
      UPDATE orders SET delivery_outcome = ?, delivery_note = ?, delivery_agent = ?, delivery_phone = ?, updated_at = ?
      WHERE id = ? AND status = 'shipped'
    `).run(outcome, note, agent, phone, now(), request.params.id);
    if (!result.changes) return response.status(409).json({ message: "Delivery updates are available for dispatched orders." });
    const order = orderFromRow(db.prepare("SELECT * FROM orders WHERE id = ?").get(request.params.id), { withUser: true });
    await notifyOrderEvent(db, order, outcome === "failed" ? "delivery_failed" : "out_for_delivery");
    response.json({ order });
  });
}
