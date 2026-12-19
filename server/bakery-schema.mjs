import crypto from "node:crypto";

function tableHasColumn(db, table, column) {
  return db.pragma(`table_info(${table})`).some((entry) => entry.name === column);
}

function rebuildCartTable(db, tableName, keyColumn, extraColumns) {
  if (tableHasColumn(db, tableName, "variant_id")) return;
  const nextName = `${tableName}_bakery`;
  db.exec(`
    CREATE TABLE ${nextName} (
      ${extraColumns}
      product_id TEXT NOT NULL REFERENCES products(id)${tableName.includes("guest") ? " ON DELETE CASCADE" : ""},
      variant_id TEXT NOT NULL DEFAULT '',
      quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 99),
      customization TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (${keyColumn}, product_id, variant_id)
    );
  `);
  db.exec(`INSERT INTO ${nextName} (${keyColumn}, product_id, variant_id, quantity, customization)
    SELECT ${keyColumn}, product_id, '', quantity, '' FROM ${tableName}`);
  db.exec(`DROP TABLE ${tableName}`);
  db.exec(`ALTER TABLE ${nextName} RENAME TO ${tableName}`);
}

export function ensureBakerySchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS product_variants (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      sku TEXT NOT NULL DEFAULT '',
      label TEXT NOT NULL,
      size TEXT NOT NULL DEFAULT '',
      flavor TEXT NOT NULL DEFAULT '',
      weight_grams INTEGER,
      price_minor INTEGER NOT NULL CHECK (price_minor >= 0),
      compare_at_price_minor INTEGER,
      stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
      customization_allowed INTEGER NOT NULL DEFAULT 1,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_product_variants_product ON product_variants(product_id);
    CREATE TABLE IF NOT EXISTS product_bundles (
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      included_product_id TEXT NOT NULL REFERENCES products(id),
      quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
      PRIMARY KEY (product_id, included_product_id)
    );
    CREATE TABLE IF NOT EXISTS delivery_zones (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      postal_codes TEXT NOT NULL,
      fee_minor INTEGER NOT NULL DEFAULT 0 CHECK (fee_minor >= 0),
      minimum_subtotal_minor INTEGER NOT NULL DEFAULT 0,
      lead_hours INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS delivery_slots (
      id TEXT PRIMARY KEY,
      zone_id TEXT NOT NULL REFERENCES delivery_zones(id) ON DELETE CASCADE,
      weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 20 CHECK (capacity > 0),
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      audience TEXT NOT NULL CHECK (audience IN ('admin', 'customer')),
      event_type TEXT NOT NULL,
      order_id TEXT REFERENCES orders(id) ON DELETE CASCADE,
      email TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      channel TEXT NOT NULL CHECK (channel IN ('in_app', 'email')),
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'read')),
      created_at TEXT NOT NULL,
      sent_at TEXT,
      read_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_audience ON notifications(audience, status, created_at);
    CREATE TABLE IF NOT EXISTS audit_events (
      id TEXT PRIMARY KEY,
      actor_id TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL DEFAULT '',
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS search_events (
      id TEXT PRIMARY KEY,
      query TEXT NOT NULL,
      result_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS backup_runs (
      id TEXT PRIMARY KEY,
      path TEXT NOT NULL,
      bytes INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  for (const [name, definition] of [
    ["ingredients", "TEXT NOT NULL DEFAULT ''"],
    ["allergens", "TEXT NOT NULL DEFAULT ''"],
    ["serving_size", "TEXT NOT NULL DEFAULT ''"],
    ["shelf_life", "TEXT NOT NULL DEFAULT ''"],
    ["prep_lead_hours", "INTEGER NOT NULL DEFAULT 0"],
    ["storage_instructions", "TEXT NOT NULL DEFAULT ''"],
    ["occasion_tags_json", "TEXT NOT NULL DEFAULT '[]'"],
    ["is_bundle", "INTEGER NOT NULL DEFAULT 0"],
  ]) {
    if (!tableHasColumn(db, "products", name)) db.exec(`ALTER TABLE products ADD COLUMN ${name} ${definition}`);
  }

  rebuildCartTable(db, "cart_items", "user_id", "user_id TEXT NOT NULL REFERENCES carts(user_id) ON DELETE CASCADE,");
  rebuildCartTable(db, "guest_cart_items", "token_hash", "token_hash TEXT NOT NULL REFERENCES guest_cart_sessions(token_hash) ON DELETE CASCADE,");

  for (const [name, definition] of [
    ["variant_id", "TEXT NOT NULL DEFAULT ''"],
    ["variant_label", "TEXT NOT NULL DEFAULT ''"],
    ["customization", "TEXT NOT NULL DEFAULT ''"],
  ]) {
    if (!tableHasColumn(db, "order_items", name)) db.exec(`ALTER TABLE order_items ADD COLUMN ${name} ${definition}`);
  }

  for (const [name, definition] of [
    ["guest_email", "TEXT NOT NULL DEFAULT ''"],
    ["guest_phone", "TEXT NOT NULL DEFAULT ''"],
    ["lookup_token_hash", "TEXT NOT NULL DEFAULT ''"],
    ["delivery_date", "TEXT"],
    ["delivery_slot_id", "TEXT"],
    ["delivery_slot_label", "TEXT NOT NULL DEFAULT ''"],
    ["tracking_number", "TEXT NOT NULL DEFAULT ''"],
    ["courier_name", "TEXT NOT NULL DEFAULT ''"],
    ["tracking_url", "TEXT NOT NULL DEFAULT ''"],
  ]) {
    if (!tableHasColumn(db, "orders", name)) db.exec(`ALTER TABLE orders ADD COLUMN ${name} ${definition}`);
  }

  if (!tableHasColumn(db, "users", "is_guest")) {
    db.exec("ALTER TABLE users ADD COLUMN is_guest INTEGER NOT NULL DEFAULT 0");
  }

  db.exec("CREATE INDEX IF NOT EXISTS idx_orders_lookup ON orders(lookup_token_hash)");
  db.exec("CREATE INDEX IF NOT EXISTS idx_orders_guest_email ON orders(guest_email)");
}

export function recordAudit(db, actorId, action, entityType, entityId, details = {}) {
  db.prepare(`
    INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, details_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(crypto.randomBytes(12).toString("hex"), actorId || null, action, entityType, entityId || "", JSON.stringify(details), new Date().toISOString());
}

export function variantsForProduct(db, productId) {
  return db.prepare("SELECT * FROM product_variants WHERE product_id = ? ORDER BY is_default DESC, created_at")
    .all(productId)
    .map(variantFromRow);
}

export function variantFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    productId: row.product_id,
    sku: row.sku,
    label: row.label,
    size: row.size,
    color: row.color || "",
    flavor: row.flavor,
    weightGrams: row.weight_grams,
    priceMinor: row.price_minor,
    compareAtPriceMinor: row.compare_at_price_minor,
    stockQuantity: row.stock_quantity,
    customizationAllowed: Boolean(row.customization_allowed),
    isDefault: Boolean(row.is_default),
  };
}

export function zoneFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    latitude: row.center_lat ?? null,
    longitude: row.center_lng ?? null,
    radiusKm: row.radius_km ?? null,
    postalCodes: String(row.postal_codes || "").split(",").map((code) => code.trim()).filter(Boolean),
    feeMinor: row.fee_minor,
    minimumSubtotalMinor: row.minimum_subtotal_minor,
    leadHours: row.lead_hours,
    active: Boolean(row.active),
  };
}

export function slotFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    zoneId: row.zone_id,
    weekday: row.weekday,
    startTime: row.start_time,
    endTime: row.end_time,
    capacity: row.capacity,
    active: Boolean(row.active),
    label: `${row.start_time}–${row.end_time}`,
  };
}

export function findZoneForPostalCode(db, postalCode) {
  const normalized = String(postalCode || "").replace(/\s/g, "");
  if (!normalized) return null;
  const zones = db.prepare("SELECT * FROM delivery_zones WHERE active = 1").all().map(zoneFromRow);
  return zones.find((zone) => zone.postalCodes.includes(normalized)) || null;
}

export function slotCapacityUsed(db, slotId, deliveryDate) {
  return db.prepare(`
    SELECT COUNT(*) AS count FROM orders
    WHERE delivery_slot_id = ? AND delivery_date = ? AND status NOT IN ('cancelled', 'refunded')
  `).get(slotId, deliveryDate)?.count || 0;
}
