import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import bcrypt from "bcryptjs";
import Database from "better-sqlite3";

const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "friends-bakery-admin-management-"));
const databasePath = path.join(tempDirectory, "store.sqlite");
const port = 44000 + Math.floor(Math.random() * 10000);
const ownerEmail = "owner-management-test@example.com";
const ownerPassword = "InitialOwnerPass123!";
const customerEmail = "customer-management-test@example.com";
const customerPassword = "InitialCustomerPass123!";
const env = {
  ...process.env,
  SQLITE_DB_PATH: databasePath,
  LOCAL_MEDIA_DIR: path.join(tempDirectory, "uploads"),
  API_PORT: String(port),
  JWT_SECRET: "integration-test-secret-with-at-least-thirty-two-characters",
  CLIENT_ORIGIN: "http://localhost:3000",
  RESEND_API_KEY: "",
  EMAIL_FROM_ADDRESS: "",
};
let server;
let serverOutput = "";
let database;
let ownerCookie;
let customerCookie;
let customerId;
let productId;
let paidOrderId;
const baseUrl = `http://127.0.0.1:${port}`;

async function request(url, options = {}) {
  const response = await fetch(`${baseUrl}${url}`, {
    ...options,
    headers: {
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...options.headers,
    },
  });
  return { response, body: await response.json() };
}

function sessionCookie(response) {
  return response.headers.get("set-cookie")?.split(";")[0];
}

describe("admin management flows", () => {
  beforeAll(async () => {
    const owner = spawnSync(process.execPath, [
      "scripts/create-admin.mjs",
      ownerEmail,
      ownerPassword,
      "Management Test Owner",
    ], { cwd: process.cwd(), env, encoding: "utf8" });
    expect(owner.status, owner.stderr || owner.stdout).toBe(0);

    server = spawn(process.execPath, ["server/index.mjs"], {
      cwd: process.cwd(),
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    server.stdout.on("data", (chunk) => { serverOutput += chunk; });
    server.stderr.on("data", (chunk) => { serverOutput += chunk; });
    let healthy = false;
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (server.exitCode !== null) break;
      try {
        const response = await fetch(`${baseUrl}/api/health`);
        healthy = response.ok;
        if (healthy) break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    expect(healthy, `API failed to start: ${serverOutput}`).toBe(true);
    database = new Database(databasePath);

    const timestamp = new Date().toISOString();
    customerId = crypto.randomBytes(12).toString("hex");
    productId = crypto.randomBytes(12).toString("hex");
    paidOrderId = crypto.randomBytes(12).toString("hex");
    database.prepare(`
      INSERT INTO users (id, name, email, password_hash, email_verified, phone, created_at, updated_at)
      VALUES (?, ?, ?, ?, 1, ?, ?, ?)
    `).run(customerId, "Management Customer", customerEmail, bcrypt.hashSync(customerPassword, 4), "9876543210", timestamp, timestamp);
    database.prepare(`
      INSERT INTO products
        (id, name, slug, description, category, subcategory, brand, price_minor, stock_quantity,
         publication_status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?)
    `).run(productId, "Test Biscuit Box", "test-biscuit-box", "A test box of handmade biscuits.", "Biscuits", "Cookies", "Friend's Bakery", 12_300, 2, timestamp, timestamp);
    database.prepare(`
      INSERT INTO orders (id, user_id, order_number, subtotal_minor, total_minor, shipping_address_json,
        status, payment_method, payment_status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'delivered', 'razorpay', 'paid', ?, ?)
    `).run(paidOrderId, customerId, "FB-MGMT-0001", 12_300, 12_300, JSON.stringify({
      fullName: "Management Customer",
      phone: "9876543210",
      addressLine1: "18 Market Road",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560001",
      country: "India",
    }), timestamp, timestamp);
    database.prepare(`
      INSERT INTO order_items (id, order_id, product_id, name, quantity, unit_price_minor)
      VALUES (?, ?, ?, ?, 1, ?)
    `).run(crypto.randomBytes(12).toString("hex"), paidOrderId, productId, "Test Biscuit Box", 12_300);

    const ownerLogin = await request("/api/admin/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: ownerEmail, password: ownerPassword }),
    });
    expect(ownerLogin.response.status).toBe(200);
    ownerCookie = sessionCookie(ownerLogin.response);
    const customerLogin = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: customerEmail, password: customerPassword }),
    });
    expect(customerLogin.response.status).toBe(200);
    customerCookie = sessionCookie(customerLogin.response);
  }, 20_000);

  afterAll(async () => {
    database?.close();
    if (server && server.exitCode === null) {
      server.kill("SIGTERM");
      await new Promise((resolve) => server.once("exit", resolve));
    }
    fs.rmSync(tempDirectory, { recursive: true, force: true });
  });

  it("reports sales, orders, customers, products, pending orders, and low stock", async () => {
    const { response, body } = await request("/api/admin/dashboard", { headers: { cookie: ownerCookie } });
    expect(response.status).toBe(200);
    expect(body.totals).toMatchObject({
      salesMinor: 12_300,
      orders: 1,
      customers: 1,
      products: 1,
      pendingOrders: 0,
      awaitingAcknowledgementOrders: 1,
    });
    expect(body.lowStockThreshold).toBe(5);
    expect(body.lowStockProducts.map((product) => product._id)).toContain(productId);
    expect(body.sales).toHaveLength(14);
    expect(body.recentOrders[0].orderNumber).toBe("FB-MGMT-0001");
  });

  it("allows admins to acknowledge booked orders once", async () => {
    const first = await request(`/api/admin/orders/${paidOrderId}/acknowledge`, {
      method: "PATCH",
      headers: { cookie: ownerCookie },
    });
    expect(first.response.status).toBe(200);
    expect(first.body.order.adminAcknowledgedAt).toEqual(expect.any(String));

    const repeated = await request(`/api/admin/orders/${paidOrderId}/acknowledge`, {
      method: "PATCH",
      headers: { cookie: ownerCookie },
    });
    expect(repeated.response.status).toBe(200);
    expect(repeated.body.order.adminAcknowledgedAt).toBe(first.body.order.adminAcknowledgedAt);

    const customerAttempt = await request(`/api/admin/orders/${paidOrderId}/acknowledge`, {
      method: "PATCH",
      headers: { cookie: customerCookie },
    });
    expect(customerAttempt.response.status).toBe(403);

    const dashboard = await request("/api/admin/dashboard", { headers: { cookie: ownerCookie } });
    expect(dashboard.body.totals.awaitingAcknowledgementOrders).toBe(0);
  });

  it("does not allow acknowledgement before online payment is complete", async () => {
    const pendingOrderId = crypto.randomBytes(12).toString("hex");
    const timestamp = new Date().toISOString();
    database.prepare(`
      INSERT INTO orders (id, user_id, order_number, subtotal_minor, total_minor, shipping_address_json,
        status, payment_method, payment_status, created_at, updated_at)
      VALUES (?, ?, ?, 1, 1, '{}', 'pending_payment', 'razorpay', 'pending', ?, ?)
    `).run(pendingOrderId, customerId, "FB-MGMT-PENDING-0001", timestamp, timestamp);

    const acknowledgement = await request(`/api/admin/orders/${pendingOrderId}/acknowledge`, {
      method: "PATCH",
      headers: { cookie: ownerCookie },
    });
    expect(acknowledgement.response.status).toBe(409);
    expect(database.prepare("SELECT admin_acknowledged_at FROM orders WHERE id = ?").get(pendingOrderId).admin_acknowledged_at).toBeNull();
    database.prepare("DELETE FROM orders WHERE id = ?").run(pendingOrderId);
  });

  it("uploads product images locally when Cloudinary is not configured", async () => {
    const form = new FormData();
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
    form.append("image", new Blob([png], { type: "image/png" }), "bakery-product.png");
    const uploadResponse = await fetch(`${baseUrl}/api/admin/media`, {
      method: "POST",
      headers: { cookie: ownerCookie },
      body: form,
    });
    const uploaded = await uploadResponse.json();
    expect(uploadResponse.status).toBe(201);
    expect(uploaded.url).toMatch(/^\/uploads\/[a-f\d]{32}\.png$/i);

    const imageResponse = await fetch(`${baseUrl}${uploaded.url}`);
    expect(imageResponse.status).toBe(200);
    expect(imageResponse.headers.get("content-type")).toContain("image/png");

    const product = await request("/api/admin/products", {
      method: "POST",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({
        name: "Temporary Uploaded Product",
        slug: "temporary-uploaded-product",
        description: "A product used to verify local image uploads.",
        category: "Temporary Upload Test",
        priceMinor: 100,
        stockQuantity: 1,
        images: [{ url: uploaded.url, publicId: uploaded.publicId, alt: "Test product" }],
      }),
    });
    expect(product.response.status).toBe(201);
    expect(product.body.product.images[0].url).toBe(uploaded.url);
    database.prepare("DELETE FROM products WHERE slug = ?").run("temporary-uploaded-product");
    database.prepare(`
      DELETE FROM categories WHERE name = ? COLLATE NOCASE
        AND NOT EXISTS (SELECT 1 FROM products WHERE category = ? COLLATE NOCASE)
        AND NOT EXISTS (SELECT 1 FROM subcategories WHERE category_id = categories.id)
    `).run("Temporary Upload Test", "Temporary Upload Test");
  });

  it("uses Argon2id for new admin passwords and upgrades legacy hashes only after valid login", async () => {
    const ownerHash = database.prepare("SELECT password_hash FROM users WHERE email = ?").get(ownerEmail).password_hash;
    const customerHash = database.prepare("SELECT password_hash FROM users WHERE email = ?").get(customerEmail).password_hash;
    expect(ownerHash).toMatch(/^\$argon2id\$/);
    expect(customerHash).toMatch(/^\$argon2id\$/);

    const legacyEmail = "legacy-management-test@example.com";
    const legacyPassword = "LegacyCustomerPass123!";
    const legacyHash = bcrypt.hashSync(legacyPassword, 4);
    const timestamp = new Date().toISOString();
    database.prepare(`
      INSERT INTO users (id, name, email, password_hash, email_verified, created_at, updated_at)
      VALUES (?, ?, ?, ?, 1, ?, ?)
    `).run(crypto.randomBytes(12).toString("hex"), "Legacy Customer", legacyEmail, legacyHash, timestamp, timestamp);

    const rejectedLogin = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: legacyEmail, password: "WrongPassword123!" }),
    });
    expect(rejectedLogin.response.status).toBe(401);
    expect(database.prepare("SELECT password_hash FROM users WHERE email = ?").get(legacyEmail).password_hash).toBe(legacyHash);

    const successfulLogin = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: legacyEmail, password: legacyPassword }),
    });
    expect(successfulLogin.response.status).toBe(200);
    expect(database.prepare("SELECT password_hash FROM users WHERE email = ?").get(legacyEmail).password_hash).toMatch(/^\$argon2id\$/);
    database.prepare("DELETE FROM users WHERE email = ?").run(legacyEmail);
  });

  it("manages categories and product lifecycle while preserving order history", async () => {
    const category = await request("/api/admin/categories", {
      method: "POST",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({ name: "Seasonal Treats" }),
    });
    expect(category.response.status).toBe(201);
    const subcategory = await request(`/api/admin/categories/${category.body.category.id}/subcategories`, {
      method: "POST",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({ name: "Gift Boxes" }),
    });
    expect(subcategory.response.status).toBe(201);
    const product = await request("/api/admin/products", {
      method: "POST",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({
        name: "Test Gift Box",
        slug: "test-gift-box",
        description: "A test assortment of bakery treats.",
        category: "Seasonal Treats",
        subcategory: "Gift Boxes",
        brand: "Friend's Bakery",
        priceMinor: 3_500,
        compareAtPriceMinor: 4_000,
        stockQuantity: 3,
        tags: ["featured"],
        specifications: { Size: "Small" },
        images: [],
        publicationStatus: "published",
      }),
    });
    expect(product.response.status).toBe(201);
    const categoryRename = await request(`/api/admin/categories/${category.body.category.id}`, {
      method: "PATCH",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({ name: "Celebration Treats" }),
    });
    expect(categoryRename.response.status).toBe(200);
    const subcategoryRename = await request(`/api/admin/subcategories/${subcategory.body.subcategory.id}`, {
      method: "PATCH",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({ name: "Celebration Boxes" }),
    });
    expect(subcategoryRename.response.status).toBe(200);
    const edited = await request(`/api/admin/products/${product.body.product._id}`, {
      method: "PATCH",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({ stockQuantity: 7, publicationStatus: "draft" }),
    });
    expect(edited.body.product).toMatchObject({ category: "Celebration Treats", subcategory: "Celebration Boxes", stockQuantity: 7, publicationStatus: "draft" });

    const blockedDelete = await request(`/api/admin/categories/${category.body.category.id}`, {
      method: "DELETE",
      headers: { cookie: ownerCookie },
    });
    expect(blockedDelete.response.status).toBe(409);
    const archived = await request(`/api/admin/products/${product.body.product._id}`, {
      method: "DELETE",
      headers: { cookie: ownerCookie },
    });
    expect(archived.body.product.publicationStatus).toBe("archived");
    expect((await request(`/api/admin/subcategories/${subcategory.body.subcategory.id}`, {
      method: "DELETE",
      headers: { cookie: ownerCookie },
    })).response.status).toBe(200);
    expect((await request(`/api/admin/categories/${category.body.category.id}`, {
      method: "DELETE",
      headers: { cookie: ownerCookie },
    })).response.status).toBe(200);
    const reactivated = await request(`/api/admin/products/${product.body.product._id}`, {
      method: "PATCH",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({ publicationStatus: "published" }),
    });
    expect(reactivated.body.product.publicationStatus).toBe("published");
  });

  it("manages homepage banners, website settings, and review moderation", async () => {
    const banner = await request("/api/admin/banners", {
      method: "POST",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({
        imageUrl: "https://example.test/promo.jpg",
        alt: "Test seasonal offer",
        href: "https://example.test/offers",
        active: true,
        position: 2,
      }),
    });
    expect(banner.response.status).toBe(201);
    expect((await request("/api/storefront")).body.banners).toHaveLength(1);
    const hiddenBanner = await request(`/api/admin/banners/${banner.body.banner.id}`, {
      method: "PATCH",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({ active: false }),
    });
    expect(hiddenBanner.response.status).toBe(200);
    expect((await request("/api/storefront")).body.banners).toHaveLength(0);
    expect((await request(`/api/admin/banners/${banner.body.banner.id}`, {
      method: "DELETE",
      headers: { cookie: ownerCookie },
    })).response.status).toBe(200);

    const settings = await request("/api/admin/store-settings", {
      method: "PATCH",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({
        shipping: { flatMinor: 0, freeThresholdMinor: null },
        tax: { rateBps: 0 },
        payments: { codEnabled: true },
        inventory: { lowStockThreshold: 8 },
        website: {
          email: "hello@bakery.test",
          phone: "9876543210",
          address: "Cumbum",
          instagram: "",
          facebook: "",
        },
        policies: {
          shipping: "Approved shipping information.",
          returns: "",
          privacy: "",
          terms: "",
        },
      }),
    });
    expect(settings.response.status).toBe(200);
    expect((await request("/api/store-settings")).body.contact).toMatchObject({ email: "hello@bakery.test", address: "Cumbum" });
    expect((await request("/api/store-settings")).body.policies.shipping).toBe("Approved shipping information.");
    expect((await request("/api/admin/dashboard", { headers: { cookie: ownerCookie } })).body.lowStockThreshold).toBe(8);

    const submitted = await request("/api/products/test-biscuit-box/reviews", {
      method: "POST",
      headers: { cookie: customerCookie },
      body: JSON.stringify({ orderId: paidOrderId, rating: 5, title: "Lovely", body: "A verified test review." }),
    });
    expect(submitted.response.status).toBe(201);
    expect(submitted.body.review.moderationStatus).toBe("pending");
    expect((await request("/api/products/test-biscuit-box/reviews")).body.reviews).toHaveLength(0);
    const pending = (await request("/api/admin/reviews", { headers: { cookie: ownerCookie } })).body.reviews[0];
    expect(pending.status).toBe("pending");
    expect((await request(`/api/admin/reviews/${pending.id}`, {
      method: "PATCH",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({ status: "approved" }),
    })).response.status).toBe(200);
    expect((await request("/api/products/test-biscuit-box/reviews")).body.reviews).toHaveLength(1);
  });

  it("shows customer order history, blocks access, and processes cancellation stock safely", async () => {
    const customers = await request("/api/admin/customers", { headers: { cookie: ownerCookie } });
    expect(customers.response.status).toBe(200);
    expect(customers.body.customers[0]).toMatchObject({ id: customerId, orderCount: 1, spendMinor: 12_300 });
    const details = await request(`/api/admin/customers/${customerId}`, { headers: { cookie: ownerCookie } });
    expect(details.body.customer.orders[0].orderNumber).toBe("FB-MGMT-0001");
    expect(details.body.customer.addresses).toEqual([]);

    const cancellationOrderId = crypto.randomBytes(12).toString("hex");
    const requestId = crypto.randomBytes(12).toString("hex");
    const timestamp = new Date().toISOString();
    database.prepare(`
      INSERT INTO orders (id, user_id, order_number, subtotal_minor, total_minor, shipping_address_json,
        status, payment_method, payment_status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, '{}', 'processing', 'cod', 'pending', ?, ?)
    `).run(cancellationOrderId, customerId, "FB-MGMT-0002", 12_300, 12_300, timestamp, timestamp);
    database.prepare(`
      INSERT INTO order_items (id, order_id, product_id, name, quantity, unit_price_minor)
      VALUES (?, ?, ?, ?, 1, ?)
    `).run(crypto.randomBytes(12).toString("hex"), cancellationOrderId, productId, "Test Biscuit Box", 12_300);
    database.prepare(`
      INSERT INTO customer_requests (id, order_id, user_id, type, reason, created_at, updated_at)
      VALUES (?, ?, ?, 'cancellation', 'Customer changed their mind', ?, ?)
    `).run(requestId, cancellationOrderId, customerId, timestamp, timestamp);
    const beforeStock = database.prepare("SELECT stock_quantity FROM products WHERE id = ?").get(productId).stock_quantity;
    const approved = await request(`/api/admin/customer-requests/${requestId}`, {
      method: "PATCH",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({ status: "approved" }),
    });
    expect(approved.response.status).toBe(200);
    expect(database.prepare("SELECT status FROM orders WHERE id = ?").get(cancellationOrderId).status).toBe("cancelled");
    expect(database.prepare("SELECT stock_quantity FROM products WHERE id = ?").get(productId).stock_quantity).toBe(beforeStock + 1);

    const refundRequestId = crypto.randomBytes(12).toString("hex");
    database.prepare(`
      INSERT INTO customer_requests (id, order_id, user_id, type, reason, status, created_at, updated_at)
      VALUES (?, ?, ?, 'refund', 'Customer refund request', 'approved', ?, ?)
    `).run(refundRequestId, paidOrderId, customerId, timestamp, timestamp);
    const recordedRefund = await request(`/api/admin/orders/${paidOrderId}/payment-status`, {
      method: "PATCH",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({ status: "refunded" }),
    });
    expect(recordedRefund.response.status).toBe(200);
    expect(recordedRefund.body.order.paymentStatus).toBe("refunded");
    expect((await request(`/api/admin/customer-requests/${refundRequestId}`, {
      method: "PATCH",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({ status: "resolved" }),
    })).response.status).toBe(200);

    const blocked = await request(`/api/admin/customers/${customerId}`, {
      method: "PATCH",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({ active: false }),
    });
    expect(blocked.response.status).toBe(200);
    expect((await request("/api/auth/me", { headers: { cookie: customerCookie } })).response.status).toBe(401);
  });
});
