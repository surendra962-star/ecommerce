export function ensureCommerceSchema(db) {
  const columns = new Set(db.pragma("table_info(orders)").map((column) => column.name));
  for (const [name, definition] of [
    ["delivery_outcome", "TEXT NOT NULL DEFAULT 'pending'"],
    ["delivery_note", "TEXT NOT NULL DEFAULT ''"],
    ["delivery_agent", "TEXT NOT NULL DEFAULT ''"],
    ["delivery_phone", "TEXT NOT NULL DEFAULT ''"],
    ["cod_collected_at", "TEXT"],
  ]) {
    if (!columns.has(name)) db.exec(`ALTER TABLE orders ADD COLUMN ${name} ${definition}`);
  }
  const zoneColumns = new Set(db.pragma("table_info(delivery_zones)").map((column) => column.name));
  for (const [name, definition] of [["center_lat", "REAL"], ["center_lng", "REAL"], ["radius_km", "REAL"]]) {
    if (!zoneColumns.has(name)) db.exec(`ALTER TABLE delivery_zones ADD COLUMN ${name} ${definition}`);
  }
  const userColumns = new Set(db.pragma("table_info(users)").map((column) => column.name));
  if (!userColumns.has("avatar_url")) db.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''");
  const variantColumns = new Set(db.pragma("table_info(product_variants)").map((column) => column.name));
  if (!variantColumns.has("color")) db.exec("ALTER TABLE product_variants ADD COLUMN color TEXT NOT NULL DEFAULT ''");
  db.exec(`
    CREATE TABLE IF NOT EXISTS support_chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id),
      sender TEXT NOT NULL CHECK(sender IN ('customer','admin')), message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS catalogue_brands (name TEXT PRIMARY KEY COLLATE NOCASE);
    INSERT OR IGNORE INTO catalogue_brands(name) SELECT DISTINCT brand FROM products WHERE brand != '';
    CREATE TRIGGER IF NOT EXISTS product_brand_insert AFTER INSERT ON products WHEN NEW.brand != '' BEGIN
      INSERT OR IGNORE INTO catalogue_brands(name) VALUES (NEW.brand);
    END;
    CREATE TRIGGER IF NOT EXISTS product_brand_update AFTER UPDATE OF brand ON products WHEN NEW.brand != '' BEGIN
      INSERT OR IGNORE INTO catalogue_brands(name) VALUES (NEW.brand);
    END;
    CREATE TABLE IF NOT EXISTS newsletter_subscriptions (
      email TEXT PRIMARY KEY COLLATE NOCASE, subscribed_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS stock_adjustments (
      id INTEGER PRIMARY KEY AUTOINCREMENT, product_id TEXT NOT NULL, variant_id TEXT NOT NULL DEFAULT '',
      previous_quantity INTEGER NOT NULL, new_quantity INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE TRIGGER IF NOT EXISTS product_stock_history AFTER UPDATE OF stock_quantity ON products
    WHEN OLD.stock_quantity != NEW.stock_quantity BEGIN
      INSERT INTO stock_adjustments(product_id, previous_quantity, new_quantity)
      VALUES(NEW.id, OLD.stock_quantity, NEW.stock_quantity);
    END;
    CREATE TRIGGER IF NOT EXISTS variant_stock_history AFTER UPDATE OF stock_quantity ON product_variants
    WHEN OLD.stock_quantity != NEW.stock_quantity BEGIN
      INSERT INTO stock_adjustments(product_id, variant_id, previous_quantity, new_quantity)
      VALUES(NEW.product_id, NEW.id, OLD.stock_quantity, NEW.stock_quantity);
    END;
    CREATE TABLE IF NOT EXISTS exchange_requests (
      id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id),
      user_id TEXT NOT NULL REFERENCES users(id), reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'submitted', created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
  `);
}
