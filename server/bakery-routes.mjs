import crypto from "node:crypto";
import path from "node:path";
import { z } from "zod";
import { backupSqliteDatabase, listBackups, restoreSqliteDatabase } from "./backups.mjs";
import {
  findZoneForPostalCode,
  recordAudit,
  slotCapacityUsed,
  slotFromRow,
  variantFromRow,
  zoneFromRow,
} from "./bakery-schema.mjs";
import { listAdminNotifications } from "./notifications.mjs";
import { rankCatalogue } from "./search.mjs";

const idSchema = z.string().regex(/^[a-f\d]{24}$/i);
const postalSchema = z.string().trim().regex(/^\d{6}$/);

export function registerBakeryRoutes(app, {
  db,
  now,
  newId,
  productFromRow,
  orderFromRow,
  requireAuth,
  requireAdmin,
  getRazorpay,
  setOrderLookupCookie,
}) {
  const backupDirectory = path.resolve(process.env.SQLITE_BACKUP_DIR || path.resolve(path.dirname(process.env.SQLITE_DB_PATH || path.resolve("data/friends-bakery.sqlite")), "backups"));
  const databasePath = process.env.SQLITE_DB_PATH
    ? path.resolve(process.env.SQLITE_DB_PATH)
    : path.resolve("data/friends-bakery.sqlite");

  app.get("/api/delivery/serviceability", (request, response) => {
    const parsed = postalSchema.safeParse(String(request.query.postalCode || ""));
    if (!parsed.success) return response.status(400).json({ message: "Enter a 6-digit PIN code." });
    const zoneCount = db.prepare("SELECT COUNT(*) AS count FROM delivery_zones WHERE active = 1").get().count;
    const zone = findZoneForPostalCode(db, parsed.data);
    if (zoneCount > 0 && !zone) {
      return response.json({ serviceable: false, message: "Friend’s Bakery does not currently deliver to this PIN code." });
    }
    response.json({
      serviceable: true,
      zone: zone || { name: "Standard delivery", feeMinor: null, leadHours: 0, postalCodes: [] },
    });
  });

  app.get("/api/delivery/slots", (request, response) => {
    const parsed = z.object({
      postalCode: postalSchema,
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }).safeParse({ postalCode: request.query.postalCode, date: request.query.date });
    if (!parsed.success) return response.status(400).json({ message: "PIN code and delivery date are required." });
    const zoneCount = db.prepare("SELECT COUNT(*) AS count FROM delivery_zones WHERE active = 1").get().count;
    const zone = findZoneForPostalCode(db, parsed.data.postalCode);
    if (zoneCount > 0 && !zone) return response.json({ slots: [], serviceable: false });
    if (!zone) return response.json({ slots: [], serviceable: true, open: true });
    const weekday = new Date(`${parsed.data.date}T12:00:00`).getDay();
    const slots = db.prepare("SELECT * FROM delivery_slots WHERE zone_id = ? AND weekday = ? AND active = 1 ORDER BY start_time")
      .all(zone.id, weekday)
      .map(slotFromRow)
      .map((slot) => ({
        ...slot,
        remaining: Math.max(0, slot.capacity - slotCapacityUsed(db, slot.id, parsed.data.date)),
      }))
      .filter((slot) => slot.remaining > 0);
    response.json({ slots, serviceable: true, zone });
  });

  app.post("/api/orders/lookup", (request, response) => {
    const parsed = z.object({
      orderNumber: z.string().trim().min(6).max(80),
      email: z.string().email().max(254),
      phone: z.string().trim().min(4).max(20),
    }).safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ message: "Order number, email, and phone are required." });
    const email = parsed.data.email.toLowerCase();
    const phoneDigits = parsed.data.phone.replace(/\D/g, "").slice(-4);
    if (phoneDigits.length < 4) return response.status(400).json({ message: "Enter the last 4 digits of the delivery phone number." });
    const row = db.prepare(`
      SELECT * FROM orders
      WHERE order_number = ? COLLATE NOCASE
        AND (
          guest_email = ?
          OR user_id IN (SELECT id FROM users WHERE email = ?)
        )
    `).get(parsed.data.orderNumber, email, email);
    if (!row) return response.status(404).json({ message: "No order matched those details." });
    const address = JSON.parse(row.shipping_address_json || "{}");
    const storedPhone = String(row.guest_phone || address.phone || "").replace(/\D/g, "").slice(-4);
    if (!storedPhone || storedPhone !== phoneDigits) {
      return response.status(404).json({ message: "No order matched those details." });
    }
    const token = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    db.prepare("UPDATE orders SET lookup_token_hash = ?, updated_at = ? WHERE id = ?")
      .run(tokenHash, now(), row.id);
    const order = orderFromRow(row);
    if (setOrderLookupCookie) setOrderLookupCookie(response, token);
    response.json({ order, lookupToken: token });
  });

  app.get("/api/orders/lookup/:token", (request, response) => {
    const token = String(request.params.token || "");
    if (!/^[a-f\d]{64}$/i.test(token)) return response.status(400).json({ message: "Invalid lookup token." });
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const row = db.prepare("SELECT * FROM orders WHERE lookup_token_hash = ?").get(tokenHash);
    const order = orderFromRow(row);
    if (!order) return response.status(404).json({ message: "Order not found." });
    response.json({ order });
  });

  app.get("/api/search/analytics", requireAuth, requireAdmin, (_request, response) => {
    const rows = db.prepare(`
      SELECT query, COUNT(*) AS searches, AVG(result_count) AS averageResults
      FROM search_events GROUP BY query ORDER BY searches DESC LIMIT 50
    `).all();
    response.json({ queries: rows });
  });

  app.get("/api/admin/notifications", requireAuth, requireAdmin, (request, response) => {
    response.json({ notifications: listAdminNotifications(db, { unreadOnly: request.query.unread === "true" }) });
  });

  app.patch("/api/admin/notifications/:id/read", requireAuth, requireAdmin, (request, response) => {
    const timestamp = now();
    const updated = db.prepare("UPDATE notifications SET status = 'read', read_at = ? WHERE id = ? AND audience = 'admin'")
      .run(timestamp, request.params.id);
    if (!updated.changes) return response.status(404).json({ message: "Notification not found." });
    response.json({ id: request.params.id, status: "read" });
  });

  app.get("/api/admin/audit", requireAuth, requireAdmin, (_request, response) => {
    const events = db.prepare("SELECT * FROM audit_events ORDER BY created_at DESC LIMIT 200").all().map((row) => ({
      id: row.id,
      actorId: row.actor_id,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      details: JSON.parse(row.details_json || "{}"),
      createdAt: row.created_at,
    }));
    response.json({ events });
  });

  app.get("/api/admin/delivery/zones", requireAuth, requireAdmin, (_request, response) => {
    const zones = db.prepare("SELECT * FROM delivery_zones ORDER BY name COLLATE NOCASE").all().map((zone) => ({
      ...zoneFromRow(zone),
      slots: db.prepare("SELECT * FROM delivery_slots WHERE zone_id = ? ORDER BY weekday, start_time").all(zone.id).map(slotFromRow),
    }));
    response.json({ zones });
  });

  app.post("/api/admin/delivery/zones", requireAuth, requireAdmin, (request, response) => {
    const parsed = z.object({
      name: z.string().trim().min(2).max(80),
      postalCodes: z.array(postalSchema).min(1).max(80),
      feeMinor: z.number().int().nonnegative().max(100_000_000),
      minimumSubtotalMinor: z.number().int().nonnegative().default(0),
      leadHours: z.number().int().min(0).max(168).default(0),
    }).safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ message: "Delivery zone details are invalid." });
    const id = newId();
    const timestamp = now();
    db.prepare(`
      INSERT INTO delivery_zones (id, name, postal_codes, fee_minor, minimum_subtotal_minor, lead_hours, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, parsed.data.name, parsed.data.postalCodes.join(","), parsed.data.feeMinor, parsed.data.minimumSubtotalMinor, parsed.data.leadHours, timestamp, timestamp);
    recordAudit(db, request.user.id, "create_delivery_zone", "delivery_zone", id, { name: parsed.data.name });
    response.status(201).json({ zone: zoneFromRow(db.prepare("SELECT * FROM delivery_zones WHERE id = ?").get(id)) });
  });

  app.post("/api/admin/delivery/slots", requireAuth, requireAdmin, (request, response) => {
    const parsed = z.object({
      zoneId: idSchema,
      weekday: z.number().int().min(0).max(6),
      startTime: z.string().regex(/^\d{2}:\d{2}$/),
      endTime: z.string().regex(/^\d{2}:\d{2}$/),
      capacity: z.number().int().min(1).max(500).default(20),
    }).safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ message: "Delivery slot details are invalid." });
    if (!db.prepare("SELECT 1 FROM delivery_zones WHERE id = ?").get(parsed.data.zoneId)) {
      return response.status(404).json({ message: "Delivery zone not found." });
    }
    const id = newId();
    const timestamp = now();
    db.prepare(`
      INSERT INTO delivery_slots (id, zone_id, weekday, start_time, end_time, capacity, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, parsed.data.zoneId, parsed.data.weekday, parsed.data.startTime, parsed.data.endTime, parsed.data.capacity, timestamp, timestamp);
    recordAudit(db, request.user.id, "create_delivery_slot", "delivery_slot", id, parsed.data);
    response.status(201).json({ slot: slotFromRow(db.prepare("SELECT * FROM delivery_slots WHERE id = ?").get(id)) });
  });

  app.post("/api/admin/products/:id/variants", requireAuth, requireAdmin, (request, response) => {
    if (!idSchema.safeParse(request.params.id).success) return response.status(400).json({ message: "Invalid product ID." });
    if (!db.prepare("SELECT 1 FROM products WHERE id = ?").get(request.params.id)) return response.status(404).json({ message: "Product not found." });
    const parsed = z.object({
      label: z.string().trim().min(1).max(120),
      size: z.string().trim().max(80).default(""),
      color: z.string().trim().max(80).default(""),
      flavor: z.string().trim().max(80).default(""),
      weightGrams: z.number().int().positive().nullable().default(null),
      sku: z.string().trim().max(80).default(""),
      priceMinor: z.number().int().nonnegative(),
      compareAtPriceMinor: z.number().int().positive().nullable().default(null),
      stockQuantity: z.number().int().nonnegative(),
      customizationAllowed: z.boolean().default(true),
      isDefault: z.boolean().default(false),
    }).safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ message: "Variant details are invalid." });
    const id = newId();
    const timestamp = now();
    db.transaction(() => {
      if (parsed.data.isDefault) {
        db.prepare("UPDATE product_variants SET is_default = 0 WHERE product_id = ?").run(request.params.id);
      }
      db.prepare(`
        INSERT INTO product_variants
          (id, product_id, sku, label, size, color, flavor, weight_grams, price_minor, compare_at_price_minor,
           stock_quantity, customization_allowed, is_default, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, request.params.id, parsed.data.sku, parsed.data.label, parsed.data.size, parsed.data.color, parsed.data.flavor,
        parsed.data.weightGrams, parsed.data.priceMinor, parsed.data.compareAtPriceMinor, parsed.data.stockQuantity,
        Number(parsed.data.customizationAllowed), Number(parsed.data.isDefault), timestamp, timestamp);
    })();
    recordAudit(db, request.user.id, "create_variant", "product", request.params.id, { variantId: id });
    response.status(201).json({
      product: productFromRow(db.prepare("SELECT * FROM products WHERE id = ?").get(request.params.id)),
      variant: variantFromRow(db.prepare("SELECT * FROM product_variants WHERE id = ?").get(id)),
    });
  });

  app.patch("/api/admin/variants/:id", requireAuth, requireAdmin, (request, response) => {
    if (!idSchema.safeParse(request.params.id).success) return response.status(400).json({ message: "Invalid variant ID." });
    const parsed = z.object({
      label: z.string().trim().min(1).max(120).optional(),
      size: z.string().trim().max(80).optional(),
      color: z.string().trim().max(80).optional(),
      flavor: z.string().trim().max(80).optional(),
      weightGrams: z.number().int().positive().nullable().optional(),
      sku: z.string().trim().max(80).optional(),
      priceMinor: z.number().int().nonnegative().optional(),
      compareAtPriceMinor: z.number().int().positive().nullable().optional(),
      stockQuantity: z.number().int().nonnegative().optional(),
      customizationAllowed: z.boolean().optional(),
      isDefault: z.boolean().optional(),
    }).safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ message: "Variant changes are invalid." });
    const current = db.prepare("SELECT * FROM product_variants WHERE id = ?").get(request.params.id);
    if (!current) return response.status(404).json({ message: "Variant not found." });
    const columns = {
      label: "label",
      size: "size",
      color: "color",
      flavor: "flavor",
      weightGrams: "weight_grams",
      sku: "sku",
      priceMinor: "price_minor",
      compareAtPriceMinor: "compare_at_price_minor",
      stockQuantity: "stock_quantity",
      customizationAllowed: "customization_allowed",
      isDefault: "is_default",
    };
    const assignments = [];
    const values = [];
    for (const [key, column] of Object.entries(columns)) {
      if (Object.hasOwn(parsed.data, key)) {
        assignments.push(`${column} = ?`);
        const value = parsed.data[key];
        values.push(typeof value === "boolean" ? Number(value) : value);
      }
    }
    db.transaction(() => {
      if (parsed.data.isDefault) db.prepare("UPDATE product_variants SET is_default = 0 WHERE product_id = ?").run(current.product_id);
      if (assignments.length) {
        assignments.push("updated_at = ?");
        values.push(now(), request.params.id);
        db.prepare(`UPDATE product_variants SET ${assignments.join(", ")} WHERE id = ?`).run(...values);
      }
    })();
    response.json({ variant: variantFromRow(db.prepare("SELECT * FROM product_variants WHERE id = ?").get(request.params.id)) });
  });

  app.patch("/api/admin/orders/:id/tracking", requireAuth, requireAdmin, (request, response) => {
    if (!idSchema.safeParse(request.params.id).success) return response.status(400).json({ message: "Invalid order ID." });
    const parsed = z.object({
      trackingNumber: z.string().trim().max(80).default(""),
      courierName: z.string().trim().max(80).default(""),
      trackingUrl: z.string().url().or(z.literal("")).default(""),
    }).safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ message: "Tracking details are invalid." });
    const updated = db.prepare(`
      UPDATE orders SET tracking_number = ?, courier_name = ?, tracking_url = ?, updated_at = ? WHERE id = ?
    `).run(parsed.data.trackingNumber, parsed.data.courierName, parsed.data.trackingUrl, now(), request.params.id);
    if (!updated.changes) return response.status(404).json({ message: "Order not found." });
    recordAudit(db, request.user.id, "update_tracking", "order", request.params.id, parsed.data);
    response.json({ order: orderFromRow(db.prepare("SELECT * FROM orders WHERE id = ?").get(request.params.id), { withUser: true }) });
  });

  app.post("/api/admin/orders/:id/refund", requireAuth, requireAdmin, async (request, response, next) => {
    try {
      if (!idSchema.safeParse(request.params.id).success) return response.status(400).json({ message: "Invalid order ID." });
      const row = db.prepare("SELECT * FROM orders WHERE id = ?").get(request.params.id);
      if (!row) return response.status(404).json({ message: "Order not found." });
      if (row.payment_method !== "razorpay" || row.payment_status !== "paid" || !row.payment_id) {
        return response.status(409).json({ message: "A Razorpay refund can only be started for a captured online payment." });
      }
      if (!["cancelled", "delivered"].includes(row.status)) {
        return response.status(409).json({ message: "Refunds are available after cancellation or delivery, following an approved request." });
      }
      const approved = db.prepare(`
        SELECT 1 FROM customer_requests WHERE order_id = ? AND type IN ('cancellation', 'return', 'refund') AND status = 'approved'
      `).get(row.id);
      if (!approved) return response.status(409).json({ message: "Approve a cancellation, return, or refund request before refunding." });
      const refund = await getRazorpay().payments.refund(row.payment_id, { amount: row.total_minor });
      const timestamp = now();
      db.transaction(() => {
        db.prepare("UPDATE orders SET payment_status = 'refunded', status = 'refunded', updated_at = ? WHERE id = ? AND payment_status = 'paid'")
          .run(timestamp, row.id);
        const items = db.prepare("SELECT product_id, variant_id, quantity FROM order_items WHERE order_id = ?").all(row.id);
        for (const item of items) {
          if (item.variant_id) {
            db.prepare("UPDATE product_variants SET stock_quantity = stock_quantity + ?, updated_at = ? WHERE id = ?")
              .run(item.quantity, timestamp, item.variant_id);
          } else if (item.product_id) {
            db.prepare("UPDATE products SET stock_quantity = stock_quantity + ?, updated_at = ? WHERE id = ?")
              .run(item.quantity, timestamp, item.product_id);
          }
        }
      }).immediate();
      recordAudit(db, request.user.id, "razorpay_refund", "order", row.id, { refundId: refund.id });
      response.json({
        order: orderFromRow(db.prepare("SELECT * FROM orders WHERE id = ?").get(row.id), { withUser: true }),
        refund: { id: refund.id, amount: refund.amount, status: refund.status },
      });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/admin/backups", requireAuth, requireAdmin, (_request, response) => {
    response.json({ backups: listBackups(backupDirectory) });
  });

  app.post("/api/admin/backups", requireAuth, requireAdmin, (request, response, next) => {
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const destination = path.join(backupDirectory, `friends-bakery-${stamp}.sqlite`);
      const backup = backupSqliteDatabase(databasePath, destination);
      db.prepare("INSERT INTO backup_runs (id, path, bytes, created_at) VALUES (?, ?, ?, ?)")
        .run(newId(), backup.path, backup.bytes, backup.createdAt);
      recordAudit(db, request.user.id, "create_backup", "database", "", { path: backup.path });
      response.status(201).json({ backup });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/admin/backups/restore", requireAuth, requireAdmin, (request, response, next) => {
    try {
      const parsed = z.object({ name: z.string().trim().min(5).max(180) }).safeParse(request.body);
      if (!parsed.success || parsed.data.name.includes("/") || parsed.data.name.includes("\\")) {
        return response.status(400).json({ message: "Choose a backup file from the backup list." });
      }
      const backupPath = path.join(backupDirectory, parsed.data.name);
      restoreSqliteDatabase(backupPath, databasePath);
      recordAudit(db, request.user.id, "restore_backup", "database", "", { name: parsed.data.name });
      response.json({ restored: true, note: "Restart the desktop app or API so it reopens the restored database." });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/internal/desktop-alerts", (request, response) => {
    const secret = process.env.DESKTOP_ALERT_SECRET;
    if (!secret || request.header("x-desktop-secret") !== secret) {
      return response.status(401).json({ message: "Desktop alerts are not authorized." });
    }
    response.json({ notifications: listAdminNotifications(db, { unreadOnly: true }).slice(0, 10) });
  });

  return { rankCatalogue };
}
