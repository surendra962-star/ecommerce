import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { ensureBakerySchema, variantsForProduct } from "./bakery-schema.mjs";
import { ensureCommerceSchema } from "./commerce-schema.mjs";
import { ensureRewardsSchema } from "./rewards.mjs";

dotenv.config({ path: ".env.local" });
dotenv.config();

const serverDirectory = path.dirname(fileURLToPath(import.meta.url));
const databasePath = process.env.SQLITE_DB_PATH
  ? path.resolve(process.env.SQLITE_DB_PATH)
  : path.resolve(serverDirectory, "../data/friends-bakery.sqlite");

fs.mkdirSync(path.dirname(databasePath), { recursive: true });

export const db = new Database(databasePath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
    is_super_admin INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    auth_version INTEGER NOT NULL DEFAULT 0,
    phone TEXT NOT NULL DEFAULT '',
    marketing_consent INTEGER NOT NULL DEFAULT 0,
    email_verified INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS addresses (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label TEXT NOT NULL DEFAULT 'Home',
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    address_line1 TEXT NOT NULL,
    address_line2 TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    postal_code TEXT NOT NULL,
    country TEXT NOT NULL DEFAULT 'India',
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_addresses_user ON addresses(user_id);
  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    subcategory TEXT NOT NULL DEFAULT '',
    brand TEXT NOT NULL DEFAULT '',
    price_minor INTEGER NOT NULL CHECK (price_minor >= 0),
    compare_at_price_minor INTEGER,
    currency TEXT NOT NULL DEFAULT 'INR',
    stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    images_json TEXT NOT NULL DEFAULT '[]',
    tags_json TEXT NOT NULL DEFAULT '[]',
    specifications_json TEXT NOT NULL DEFAULT '{}',
    publication_status TEXT NOT NULL DEFAULT 'draft'
      CHECK (publication_status IN ('draft', 'published', 'archived')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_products_status_category
    ON products(publication_status, category);
  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS subcategories (
    id TEXT PRIMARY KEY,
    category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    name TEXT NOT NULL COLLATE NOCASE,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(category_id, name)
  );
  CREATE TABLE IF NOT EXISTS store_banners (
    id TEXT PRIMARY KEY,
    image_url TEXT NOT NULL,
    public_id TEXT NOT NULL DEFAULT '',
    alt TEXT NOT NULL,
    href TEXT NOT NULL DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 1,
    position INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS carts (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cart_items (
    user_id TEXT NOT NULL REFERENCES carts(user_id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id),
    quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 99),
    PRIMARY KEY (user_id, product_id)
  );
  CREATE TABLE IF NOT EXISTS guest_cart_sessions (
    token_hash TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_guest_cart_sessions_expiry ON guest_cart_sessions(expires_at);
  CREATE TABLE IF NOT EXISTS guest_cart_items (
    token_hash TEXT NOT NULL REFERENCES guest_cart_sessions(token_hash) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 99),
    PRIMARY KEY (token_hash, product_id)
  );
  CREATE TABLE IF NOT EXISTS wishlists (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, product_id)
  );
  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    order_number TEXT NOT NULL UNIQUE,
    subtotal_minor INTEGER NOT NULL,
    shipping_minor INTEGER NOT NULL DEFAULT 0,
    tax_minor INTEGER NOT NULL DEFAULT 0,
    discount_minor INTEGER NOT NULL DEFAULT 0,
    coupon_code TEXT NOT NULL DEFAULT '',
    total_minor INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    shipping_address_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_payment'
      CHECK (status IN ('pending_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded')),
    payment_method TEXT NOT NULL DEFAULT 'razorpay'
      CHECK (payment_method IN ('razorpay', 'cod')),
    payment_status TEXT NOT NULL DEFAULT 'pending'
      CHECK (payment_status IN ('pending', 'paid', 'refunded')),
    reservation_expires_at TEXT,
    payment_order_id TEXT NOT NULL DEFAULT '',
    payment_id TEXT NOT NULL DEFAULT '',
    admin_acknowledged_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_orders_reservation ON orders(status, reservation_expires_at);
  CREATE TABLE IF NOT EXISTS order_items (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    image TEXT NOT NULL DEFAULT '',
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price_minor INTEGER NOT NULL CHECK (unit_price_minor >= 0)
  );
  CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    product_id TEXT NOT NULL REFERENCES products(id),
    order_id TEXT NOT NULL REFERENCES orders(id),
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    title TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL,
    verified_purchase INTEGER NOT NULL DEFAULT 1,
    moderation_status TEXT NOT NULL DEFAULT 'approved'
      CHECK (moderation_status IN ('pending', 'approved', 'rejected')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (user_id, product_id, order_id)
  );
  CREATE INDEX IF NOT EXISTS idx_reviews_product_created ON reviews(product_id, created_at);
  CREATE TABLE IF NOT EXISTS password_resets (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS email_verifications (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS customer_requests (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('cancellation', 'return', 'refund')),
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'submitted'
      CHECK (status IN ('submitted', 'under_review', 'approved', 'rejected', 'resolved')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_customer_requests_user ON customer_requests(user_id, created_at);
  CREATE TABLE IF NOT EXISTS coupons (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE COLLATE NOCASE,
    discount_type TEXT NOT NULL CHECK (discount_type IN ('fixed', 'percent')),
    discount_value INTEGER NOT NULL CHECK (discount_value > 0),
    minimum_subtotal_minor INTEGER NOT NULL DEFAULT 0,
    maximum_discount_minor INTEGER,
    max_redemptions INTEGER,
    redemption_count INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    expires_at TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS store_settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS contact_messages (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'read', 'closed')),
    created_at TEXT NOT NULL
  );
`);

const productColumns = new Set(db.pragma("table_info(products)").map((column) => column.name));
for (const [name, definition] of [
  ["subcategory", "TEXT NOT NULL DEFAULT ''"],
  ["brand", "TEXT NOT NULL DEFAULT ''"],
  ["compare_at_price_minor", "INTEGER"],
  ["specifications_json", "TEXT NOT NULL DEFAULT '{}'"],
]) {
  if (!productColumns.has(name)) db.exec(`ALTER TABLE products ADD COLUMN ${name} ${definition}`);
}

const reviewColumns = new Set(db.pragma("table_info(reviews)").map((column) => column.name));
if (!reviewColumns.has("moderation_status")) {
  db.exec("ALTER TABLE reviews ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'approved' CHECK (moderation_status IN ('pending', 'approved', 'rejected'))");
}

for (const row of db.prepare("SELECT DISTINCT category FROM products WHERE publication_status != 'archived' AND trim(category) != ''").all()) {
  const timestamp = now();
  db.prepare("INSERT OR IGNORE INTO categories (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)")
    .run(newId(), row.category.trim(), timestamp, timestamp);
}
for (const row of db.prepare("SELECT DISTINCT category, subcategory FROM products WHERE publication_status != 'archived' AND trim(category) != '' AND trim(subcategory) != ''").all()) {
  const category = db.prepare("SELECT id FROM categories WHERE name = ? COLLATE NOCASE").get(row.category.trim());
  if (!category) continue;
  const timestamp = now();
  db.prepare("INSERT OR IGNORE INTO subcategories (id, category_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")
    .run(newId(), category.id, row.subcategory.trim(), timestamp, timestamp);
}

const orderColumns = new Set(db.pragma("table_info(orders)").map((column) => column.name));
for (const [name, definition] of [
  ["discount_minor", "INTEGER NOT NULL DEFAULT 0"],
  ["coupon_code", "TEXT NOT NULL DEFAULT ''"],
  ["payment_method", "TEXT NOT NULL DEFAULT 'razorpay' CHECK (payment_method IN ('razorpay', 'cod'))"],
  ["payment_status", "TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'refunded'))"],
  ["admin_acknowledged_at", "TEXT"],
]) {
  if (!orderColumns.has(name)) db.exec(`ALTER TABLE orders ADD COLUMN ${name} ${definition}`);
}
db.exec(`
  UPDATE orders SET payment_status = 'paid'
  WHERE payment_method = 'razorpay' AND status IN ('paid', 'processing', 'shipped', 'delivered')
    AND payment_status = 'pending'
`);

const userColumns = new Set(db.pragma("table_info(users)").map((column) => column.name));
for (const [name, definition] of [
  ["is_super_admin", "INTEGER NOT NULL DEFAULT 0"],
  ["is_active", "INTEGER NOT NULL DEFAULT 1"],
  ["auth_version", "INTEGER NOT NULL DEFAULT 0"],
  ["email_verified", "INTEGER NOT NULL DEFAULT 1"],
]) {
  if (!userColumns.has(name)) db.exec(`ALTER TABLE users ADD COLUMN ${name} ${definition}`);
}

db.exec(`
  CREATE TABLE IF NOT EXISTS admin_password_resets (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_admin_password_resets_expiry
    ON admin_password_resets(expires_at);
`);

ensureBakerySchema(db);
ensureCommerceSchema(db);
ensureRewardsSchema(db);

export function newId() {
  return crypto.randomBytes(12).toString("hex");
}

export function now() {
  return new Date().toISOString();
}

function parseJson(value) {
  try {
    return JSON.parse(value);
  } catch (error) {
    throw new Error("Stored database JSON is invalid.", { cause: error });
  }
}

export function productFromRow(row) {
  if (!row) return null;
  const ratingSummary = db.prepare("SELECT COUNT(*) AS count, COALESCE(ROUND(AVG(rating), 1), 0) AS average FROM reviews WHERE product_id = ? AND moderation_status = 'approved'")
    .get(row.id);
  return {
    _id: row.id,
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    category: row.category,
    subcategory: row.subcategory || "",
    brand: row.brand || "",
    priceMinor: row.price_minor,
    compareAtPriceMinor: row.compare_at_price_minor,
    currency: row.currency,
    stockQuantity: row.stock_quantity,
    images: parseJson(row.images_json, []),
    tags: parseJson(row.tags_json),
    specifications: parseJson(row.specifications_json || "{}"),
    ingredients: row.ingredients || "",
    allergens: row.allergens || "",
    servingSize: row.serving_size || "",
    shelfLife: row.shelf_life || "",
    prepLeadHours: row.prep_lead_hours || 0,
    storageInstructions: row.storage_instructions || "",
    occasionTags: parseJson(row.occasion_tags_json || "[]"),
    isBundle: Boolean(row.is_bundle),
    variants: variantsForProduct(db, row.id),
    ratingAverage: ratingSummary.average,
    ratingCount: ratingSummary.count,
    publicationStatus: row.publication_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function cartLineFromRow(row) {
  const product = productFromRow(row);
  const variant = (product.variants || []).find((item) => item.id === row.variant_id) || null;
  const priceMinor = variant ? variant.priceMinor : product.priceMinor;
  const stockQuantity = variant ? variant.stockQuantity : product.stockQuantity;
  return {
    product: { ...product, priceMinor, stockQuantity },
    variant,
    variantId: row.variant_id || "",
    customization: row.customization || "",
    quantity: row.quantity,
  };
}

export function userFromRow(row, { includePassword = false, includeAddresses = false } = {}) {
  if (!row) return null;
  const user = {
    _id: row.id,
    id: row.id,
    name: row.name,
    email: row.email,
    emailVerified: Boolean(row.email_verified),
    role: row.is_super_admin ? "super_admin" : row.role,
    phone: row.phone,
    avatarUrl: row.avatar_url || "",
    marketingConsent: Boolean(row.marketing_consent),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    wishlist: db.prepare("SELECT product_id FROM wishlists WHERE user_id = ? ORDER BY created_at DESC").all(row.id).map((item) => item.product_id),
  };
  if (includePassword) user.passwordHash = row.password_hash;
  if (includeAddresses) {
    user.addresses = db.prepare("SELECT * FROM addresses WHERE user_id = ? ORDER BY created_at DESC")
      .all(row.id).map(addressFromRow);
  }
  return user;
}

export function addressFromRow(row) {
  return {
    _id: row.id,
    id: row.id,
    label: row.label,
    fullName: row.full_name,
    phone: row.phone,
    addressLine1: row.address_line1,
    addressLine2: row.address_line2,
    city: row.city,
    state: row.state,
    postalCode: row.postal_code,
    country: row.country,
    isDefault: Boolean(row.is_default),
  };
}

export function orderFromRow(row, { withUser = false } = {}) {
  if (!row) return null;
  const order = {
    _id: row.id,
    id: row.id,
    user: row.user_id,
    orderNumber: row.order_number,
    items: db.prepare("SELECT * FROM order_items WHERE order_id = ?").all(row.id).map((item) => ({
      _id: item.id,
      product: item.product_id,
      name: item.name,
      image: item.image,
      quantity: item.quantity,
      unitPriceMinor: item.unit_price_minor,
      variantId: item.variant_id || "",
      variantLabel: item.variant_label || "",
      customization: item.customization || "",
    })),
    subtotalMinor: row.subtotal_minor,
    shippingMinor: row.shipping_minor,
    taxMinor: row.tax_minor,
    discountMinor: row.discount_minor || 0,
    couponCode: row.coupon_code || "",
    totalMinor: row.total_minor,
    currency: row.currency,
    shippingAddress: parseJson(row.shipping_address_json, {}),
    status: row.status,
    paymentMethod: row.payment_method || "razorpay",
    paymentStatus: row.payment_status || "pending",
    adminAcknowledgedAt: row.admin_acknowledged_at || null,
    reservationExpiresAt: row.reservation_expires_at,
    paymentOrderId: row.payment_order_id,
    paymentId: row.payment_id,
    guestEmail: row.guest_email || "",
    guestPhone: row.guest_phone || "",
    deliveryOutcome: row.delivery_outcome || (row.status === "delivered" ? "delivered" : "pending"),
    deliveryNote: row.delivery_note || "",
    deliveryAgent: row.delivery_agent || "",
    deliveryPhone: row.delivery_phone || "",
    codCollectedAt: row.cod_collected_at || null,
    deliveryDate: row.delivery_date || null,
    deliverySlotId: row.delivery_slot_id || null,
    deliverySlotLabel: row.delivery_slot_label || "",
    trackingNumber: row.tracking_number || "",
    courierName: row.courier_name || "",
    trackingUrl: row.tracking_url || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (withUser) {
    const user = db.prepare("SELECT id, name, email, phone FROM users WHERE id = ?").get(row.user_id);
    order.user = user ? { _id: user.id, id: user.id, name: user.name, email: user.email, phone: user.phone } : {
      _id: null,
      id: null,
      name: row.guest_email ? "Guest" : "Customer",
      email: row.guest_email || "",
      phone: row.guest_phone || "",
    };
  }
  return order;
}

export function cartFromRows(userId) {
  const items = db.prepare(`
    SELECT ci.quantity, ci.variant_id, ci.customization, p.*
    FROM cart_items ci JOIN products p ON p.id = ci.product_id
    WHERE ci.user_id = ? ORDER BY p.name COLLATE NOCASE
  `).all(userId).map(cartLineFromRow);
  return { user: userId, items };
}

export function guestCartFromRows(tokenHash) {
  const items = db.prepare(`
    SELECT ci.quantity, ci.variant_id, ci.customization, p.*
    FROM guest_cart_items ci JOIN products p ON p.id = ci.product_id
    WHERE ci.token_hash = ? ORDER BY p.name COLLATE NOCASE
  `).all(tokenHash).map(cartLineFromRow);
  return { user: null, items };
}

export function createProduct(product) {
  const timestamp = now();
  const id = newId();
  db.prepare(`
    INSERT INTO products
      (id, name, slug, description, category, subcategory, brand, price_minor,
       compare_at_price_minor, currency, stock_quantity, images_json, tags_json,
       specifications_json, publication_status, ingredients, allergens, serving_size,
       shelf_life, prep_lead_hours, storage_instructions, occasion_tags_json, is_bundle,
       created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, product.name, product.slug, product.description, product.category,
    product.subcategory ?? "", product.brand ?? "", product.priceMinor, product.compareAtPriceMinor ?? null,
    product.stockQuantity, JSON.stringify(product.images ?? []), JSON.stringify(product.tags ?? []),
    JSON.stringify(product.specifications ?? {}),
    product.publicationStatus ?? "draft",
    product.ingredients ?? "", product.allergens ?? "", product.servingSize ?? "",
    product.shelfLife ?? "", product.prepLeadHours ?? 0, product.storageInstructions ?? "",
    JSON.stringify(product.occasionTags ?? []), Number(Boolean(product.isBundle)),
    timestamp, timestamp);
  return productFromRow(db.prepare("SELECT * FROM products WHERE id = ?").get(id));
}

export function updateProduct(id, changes) {
  const columns = {
    name: "name",
    slug: "slug",
    description: "description",
    category: "category",
    subcategory: "subcategory",
    brand: "brand",
    priceMinor: "price_minor",
    compareAtPriceMinor: "compare_at_price_minor",
    stockQuantity: "stock_quantity",
    publicationStatus: "publication_status",
    ingredients: "ingredients",
    allergens: "allergens",
    servingSize: "serving_size",
    shelfLife: "shelf_life",
    prepLeadHours: "prep_lead_hours",
    storageInstructions: "storage_instructions",
    isBundle: "is_bundle",
  };
  const assignments = [];
  const values = [];
  for (const [key, column] of Object.entries(columns)) {
    if (Object.hasOwn(changes, key)) {
      assignments.push(`${column} = ?`);
      values.push(key === "isBundle" ? Number(Boolean(changes[key])) : changes[key]);
    }
  }
  for (const [key, column] of [["images", "images_json"], ["tags", "tags_json"], ["specifications", "specifications_json"], ["occasionTags", "occasion_tags_json"]]) {
    if (Object.hasOwn(changes, key)) {
      assignments.push(`${column} = ?`);
      values.push(key === "isBundle" ? Number(Boolean(changes[key])) : JSON.stringify(changes[key]));
    }
  }
  if (assignments.length) {
    assignments.push("updated_at = ?");
    values.push(now(), id);
    db.prepare(`UPDATE products SET ${assignments.join(", ")} WHERE id = ?`).run(...values);
  }
  return productFromRow(db.prepare("SELECT * FROM products WHERE id = ?").get(id));
}
