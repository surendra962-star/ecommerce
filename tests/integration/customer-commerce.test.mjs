import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import bcrypt from "bcryptjs";
import Database from "better-sqlite3";

const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "common-goods-customer-"));
const databasePath = path.join(tempDirectory, "store.sqlite");
const port = 44000 + Math.floor(Math.random() * 10000);
const ownerEmail = "owner-customer-test@example.com";
const ownerPassword = "InitialOwnerPass123!";
const customerEmail = "customer-commerce-test@example.com";
const customerPassword = "InitialCustomerPass123!";
const env = {
  ...process.env,
  SQLITE_DB_PATH: databasePath,
  API_PORT: String(port),
  JWT_SECRET: "integration-test-secret-with-at-least-thirty-two-characters",
  CLIENT_ORIGIN: "http://localhost:3000",
  RESEND_API_KEY: "",
  EMAIL_FROM_ADDRESS: "",
};
let server;
let serverOutput = "";
let database;
let customerCookie;
let ownerCookie;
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

function tokenHash(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

describe("customer commerce flows", () => {
  beforeAll(async () => {
    const owner = spawnSync(process.execPath, [
      "scripts/create-admin.mjs",
      ownerEmail,
      ownerPassword,
      "Customer Test Owner",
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
    const customerId = crypto.randomBytes(12).toString("hex");
    database.prepare(`
      INSERT INTO users (id, name, email, password_hash, email_verified, created_at, updated_at)
      VALUES (?, ?, ?, ?, 1, ?, ?)
    `).run(customerId, "Test Customer", customerEmail, bcrypt.hashSync(customerPassword, 4), timestamp, timestamp);
    database.prepare(`
      INSERT INTO products
        (id, name, slug, description, category, subcategory, brand, price_minor, compare_at_price_minor,
         currency, stock_quantity, images_json, tags_json, specifications_json, publication_status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?, 'published', ?, ?)
    `).run(
      "0123456789abcdef01234567",
      "Test Linen Throw",
      "test-linen-throw",
      "A durable linen throw for the home.",
      "Linen",
      "Throws",
      "Friend’s Bakery",
      10_000,
      12_000,
      8,
      JSON.stringify([{ url: "https://example.test/throw.jpg", alt: "Linen throw" }]),
      JSON.stringify(["featured"]),
      JSON.stringify({ Material: "Linen" }),
      timestamp,
      timestamp,
    );

    const customerLogin = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: customerEmail, password: customerPassword }),
    });
    expect(customerLogin.response.status).toBe(200);
    customerCookie = sessionCookie(customerLogin.response);

    const ownerLogin = await request("/api/admin/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: ownerEmail, password: ownerPassword }),
    });
    expect(ownerLogin.response.status).toBe(200);
    ownerCookie = sessionCookie(ownerLogin.response);
  }, 20_000);

  afterAll(async () => {
    database?.close();
    if (server && server.exitCode === null) {
      server.kill("SIGTERM");
      await new Promise((resolve) => server.once("exit", resolve));
    }
    fs.rmSync(tempDirectory, { recursive: true, force: true });
  });

  it("filters and merchandises products; calculates and redeems configured offers; cancels safely", async () => {
    const createdProduct = await request("/api/admin/products", {
      method: "POST",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({
        name: "Test Carry Bag",
        slug: "test-carry-bag",
        description: "A sturdy canvas bag for daily use.",
        category: "Carry",
        subcategory: "Bags",
        brand: "Friend’s Bakery",
        priceMinor: 5_000,
        compareAtPriceMinor: null,
        stockQuantity: 3,
        tags: ["new"],
        specifications: { Material: "Canvas" },
        images: [],
        publicationStatus: "published",
      }),
    });
    expect(createdProduct.response.status).toBe(201);
    expect(createdProduct.body.product.brand).toBe("Friend’s Bakery");
    expect(createdProduct.body.product.publicationStatus).toBe("published");

    const filtered = await request("/api/products?q=linen&brand=Friend%E2%80%99s%20Bakery&minPrice=9000&sort=price_asc");
    expect(filtered.response.status).toBe(200);
    expect(filtered.body.products).toHaveLength(1);
    expect(filtered.body.products[0].compareAtPriceMinor).toBe(12_000);
    expect(filtered.body.products[0].specifications.Material).toBe("Linen");

    const storefront = await request("/api/storefront");
    expect(storefront.body.categories).toContain("Linen");
    expect(storefront.body.featured[0].slug).toBe("test-linen-throw");
    expect(storefront.body.offers[0].slug).toBe("test-linen-throw");

    const added = await request("/api/cart/items", {
      method: "POST",
      headers: { cookie: customerCookie },
      body: JSON.stringify({ productId: "0123456789abcdef01234567", quantity: 2 }),
    });
    expect(added.response.status).toBe(200);

    const unconfiguredQuote = await request("/api/checkout/quote", {
      method: "POST",
      headers: { cookie: customerCookie },
      body: JSON.stringify({ couponCode: "" }),
    });
    expect(unconfiguredQuote.response.status).toBe(200);
    expect(unconfiguredQuote.body.quote.configured).toBe(false);

    const settings = await request("/api/admin/store-settings", {
      method: "PATCH",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({
        shipping: { flatMinor: 500, freeThresholdMinor: 50_000 },
        tax: { rateBps: 500 },
      }),
    });
    expect(settings.response.status).toBe(200);

    const coupon = await request("/api/admin/coupons", {
      method: "POST",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({
        code: "SAVE10",
        discountType: "percent",
        discountValue: 10,
        minimumSubtotalMinor: 1_000,
        maximumDiscountMinor: null,
        maxRedemptions: 1,
        expiresAt: null,
      }),
    });
    expect(coupon.response.status).toBe(201);

    const quote = await request("/api/checkout/quote", {
      method: "POST",
      headers: { cookie: customerCookie },
      body: JSON.stringify({ couponCode: "SAVE10" }),
    });
    expect(quote.response.status).toBe(200);
    expect(quote.body.quote).toMatchObject({
      configured: true,
      subtotalMinor: 20_000,
      discountMinor: 2_000,
      shippingMinor: 500,
      taxMinor: 925,
      totalMinor: 19_425,
    });

    const createdOrder = await request("/api/orders", {
      method: "POST",
      headers: { cookie: customerCookie },
      body: JSON.stringify({
        couponCode: "SAVE10",
        shippingAddress: {
          fullName: "Test Customer",
          phone: "9876543210",
          addressLine1: "18 Market Road",
          city: "Bengaluru",
          state: "Karnataka",
          postalCode: "560001",
          country: "India",
        },
      }),
    });
    expect(createdOrder.response.status).toBe(201);
    expect(createdOrder.body.order.totalMinor).toBe(19_425);
    expect(database.prepare("SELECT redemption_count FROM coupons WHERE code = 'SAVE10'").get().redemption_count).toBe(1);

    const cancelled = await request(`/api/orders/${createdOrder.body.order._id}/cancellation`, {
      method: "POST",
      headers: { cookie: customerCookie },
      body: JSON.stringify({ reason: "Changed my mind" }),
    });
    expect(cancelled.response.status).toBe(200);
    expect(cancelled.body.order.status).toBe("cancelled");
    expect(database.prepare("SELECT stock_quantity FROM products WHERE id = ?").get("0123456789abcdef01234567").stock_quantity).toBe(8);
    expect(database.prepare("SELECT redemption_count FROM coupons WHERE code = 'SAVE10'").get().redemption_count).toBe(0);

    const limitedCoupon = await request("/api/promotions/apply", {
      method: "POST",
      body: JSON.stringify({ code: "SAVE10", subtotalMinor: 20_000 }),
    });
    expect(limitedCoupon.response.status).toBe(200);

    await request("/api/cart/items", {
      method: "POST",
      headers: { cookie: customerCookie },
      body: JSON.stringify({ productId: "0123456789abcdef01234567", quantity: 1 }),
    });
    const deliveredOrder = await request("/api/orders", {
      method: "POST",
      headers: { cookie: customerCookie },
      body: JSON.stringify({
        shippingAddress: {
          fullName: "Test Customer",
          phone: "9876543210",
          addressLine1: "18 Market Road",
          city: "Bengaluru",
          state: "Karnataka",
          postalCode: "560001",
          country: "India",
        },
      }),
    });
    expect(deliveredOrder.response.status).toBe(201);
    database.prepare("UPDATE orders SET status = 'delivered' WHERE id = ?").run(deliveredOrder.body.order._id);
    const returnRequest = await request(`/api/orders/${deliveredOrder.body.order._id}/returns`, {
      method: "POST",
      headers: { cookie: customerCookie },
      body: JSON.stringify({ type: "return", reason: "The size is not suitable." }),
    });
    expect(returnRequest.response.status).toBe(201);
    expect(returnRequest.body.request.status).toBe("submitted");
    const staffRequests = await request("/api/admin/customer-requests", { headers: { cookie: ownerCookie } });
    expect(staffRequests.body.requests).toHaveLength(1);
  }, 20_000);

  it("places COD orders with payment due until an administrator confirms collection", async () => {
    const settings = await request("/api/admin/store-settings", {
      method: "PATCH",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({
        shipping: { flatMinor: 0, freeThresholdMinor: null },
        tax: { rateBps: 0 },
        payments: { codEnabled: true },
      }),
    });
    expect(settings.response.status).toBe(200);
    expect(settings.body.payments.codEnabled).toBe(true);

    await request("/api/cart/items", {
      method: "POST",
      headers: { cookie: customerCookie },
      body: JSON.stringify({ productId: "0123456789abcdef01234567", quantity: 1 }),
    });
    const created = await request("/api/orders", {
      method: "POST",
      headers: { cookie: customerCookie },
      body: JSON.stringify({
        paymentMethod: "cod",
        shippingAddress: {
          fullName: "Test Customer",
          phone: "9876543210",
          addressLine1: "18 Market Road",
          city: "Bengaluru",
          state: "Karnataka",
          postalCode: "560001",
          country: "India",
        },
      }),
    });
    expect(created.response.status).toBe(201);
    expect(created.body.order).toMatchObject({
      status: "processing",
      paymentMethod: "cod",
      paymentStatus: "pending",
      reservationExpiresAt: null,
    });
    expect((await request("/api/cart", { headers: { cookie: customerCookie } })).body.cart.items).toHaveLength(0);

    const collected = await request(`/api/admin/orders/${created.body.order._id}/payment-status`, {
      method: "PATCH",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({ status: "paid" }),
    });
    expect(collected.response.status).toBe(200);
    expect(collected.body.order.paymentStatus).toBe("paid");

    const disabledSettings = await request("/api/admin/store-settings", {
      method: "PATCH",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({
        shipping: { flatMinor: 0, freeThresholdMinor: null },
        tax: { rateBps: 0 },
        payments: { codEnabled: false },
      }),
    });
    expect(disabledSettings.response.status).toBe(200);
    expect(disabledSettings.body.payments.codEnabled).toBe(false);
    await request("/api/cart/items", {
      method: "POST",
      headers: { cookie: customerCookie },
      body: JSON.stringify({ productId: "0123456789abcdef01234567", quantity: 1 }),
    });
    const disabledCod = await request("/api/orders", {
      method: "POST",
      headers: { cookie: customerCookie },
      body: JSON.stringify({
        paymentMethod: "cod",
        shippingAddress: {
          fullName: "Test Customer",
          phone: "9876543210",
          addressLine1: "18 Market Road",
          city: "Bengaluru",
          state: "Karnataka",
          postalCode: "560001",
          country: "India",
        },
      }),
    });
    expect(disabledCod.response.status).toBe(409);
    expect((await request("/api/cart", { headers: { cookie: customerCookie } })).body.cart.items).toHaveLength(1);
  });

  it("persists guest baskets in an HttpOnly cookie and merges them into the customer cart on sign-in", async () => {
    const guestAdd = await request("/api/cart/items", {
      method: "POST",
      body: JSON.stringify({ productId: "0123456789abcdef01234567", quantity: 2 }),
    });
    expect(guestAdd.response.status).toBe(200);
    const guestCookie = sessionCookie(guestAdd.response);
    expect(guestCookie).toMatch(/^friends_bakery_cart=/);
    expect(guestAdd.response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(guestAdd.response.headers.get("set-cookie")).toContain("SameSite=Lax");
    expect(guestAdd.response.headers.get("set-cookie")).toContain("Max-Age=2592000");
    expect(guestAdd.body.cart.items[0].quantity).toBe(2);
    const guestToken = guestCookie.split("=")[1];
    const guestTokenHash = tokenHash(guestToken);
    expect(database.prepare("SELECT 1 FROM guest_cart_sessions WHERE token_hash = ?").get(guestTokenHash)).toBeDefined();
    expect(database.prepare("SELECT 1 FROM guest_cart_sessions WHERE token_hash = ?").get(guestToken)).toBeUndefined();

    const guestCart = await request("/api/cart", { headers: { cookie: guestCookie } });
    expect(guestCart.body.cart.items).toHaveLength(1);

    const customerId = crypto.randomBytes(12).toString("hex");
    const email = "guest-cart-customer@example.com";
    const timestamp = new Date().toISOString();
    database.prepare(`
      INSERT INTO users (id, name, email, password_hash, email_verified, created_at, updated_at)
      VALUES (?, ?, ?, ?, 1, ?, ?)
    `).run(customerId, "Guest Cart Customer", email, bcrypt.hashSync(customerPassword, 4), timestamp, timestamp);
    database.prepare("INSERT INTO carts (user_id, updated_at) VALUES (?, ?)").run(customerId, timestamp);
    database.prepare("INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)")
      .run(customerId, "0123456789abcdef01234567", 1);
    const login = await request("/api/auth/login", {
      method: "POST",
      headers: { cookie: guestCookie },
      body: JSON.stringify({ email, password: customerPassword }),
    });
    expect(login.response.status).toBe(200);
    const customerSession = sessionCookie(login.response);
    expect(customerSession).toMatch(/^friends_bakery_session=/);
    expect(login.response.headers.get("set-cookie")).toContain("friends_bakery_cart=");
    const customerCart = await request("/api/cart", { headers: { cookie: customerSession } });
    expect(customerCart.body.cart.items[0].quantity).toBe(3);

    expect(database.prepare("SELECT 1 FROM guest_cart_sessions WHERE token_hash = ?")
      .get(guestTokenHash)).toBeUndefined();
    const logout = await request("/api/auth/logout", { method: "POST", headers: { cookie: customerSession } });
    expect(logout.response.status).toBe(200);
    const newGuestCart = await request("/api/cart");
    expect(newGuestCart.body.cart.items).toHaveLength(0);
  });

  it("returns other published products from the same category as related items", async () => {
    const sibling = await request("/api/admin/products", {
      method: "POST",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({
        name: "Test Linen Pillow",
        slug: "test-linen-pillow",
        description: "A test product in the linen category.",
        category: "Linen",
        subcategory: "Pillows",
        brand: "Friend’s Bakery",
        priceMinor: 4_000,
        compareAtPriceMinor: null,
        stockQuantity: 2,
        tags: [],
        specifications: {},
        images: [],
        publicationStatus: "published",
      }),
    });
    expect(sibling.response.status).toBe(201);

    const related = await request("/api/products/test-linen-throw/related");
    expect(related.response.status).toBe(200);
    expect(related.body.products.map((product) => product.slug)).toContain("test-linen-pillow");
    expect(related.body.products.map((product) => product.slug)).not.toContain("test-linen-throw");
  });

  it("enforces customer ownership, edits addresses, verifies emails and consumes reset tokens once", async () => {
    const registrationEmail = "new-customer-test@example.com";
    const registrationPassword = "AValidPassword123!";
    const registration = await request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name: "New Customer", email: registrationEmail, password: registrationPassword }),
    });
    expect(registration.response.status).toBe(201);
    expect(registration.body.message).toMatch(/can now sign in/i);

    const duplicateRegistration = await request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name: "Duplicate Customer", email: registrationEmail.toUpperCase(), password: registrationPassword }),
    });
    expect(duplicateRegistration.response.status).toBe(409);

    const registeredLogin = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: registrationEmail, password: registrationPassword }),
    });
    expect(registeredLogin.response.status).toBe(200);
    expect(registeredLogin.body.user).toMatchObject({ name: "New Customer", email: registrationEmail, role: "customer" });

    const invalidRegisteredLogin = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: registrationEmail, password: "WrongPassword123!" }),
    });
    expect(invalidRegisteredLogin.response.status).toBe(401);

    const adminCustomers = await request("/api/admin/customers", { headers: { cookie: ownerCookie } });
    expect(adminCustomers.response.status).toBe(200);
    expect(adminCustomers.body.customers).toContainEqual(expect.objectContaining({
      name: "New Customer",
      email: registrationEmail,
      emailVerified: true,
    }));

    const savedAddress = await request("/api/auth/addresses", {
      method: "POST",
      headers: { cookie: customerCookie },
      body: JSON.stringify({
        label: "Home",
        fullName: "Test Customer",
        phone: "9876543210",
        addressLine1: "18 Market Road",
        addressLine2: "",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560001",
        country: "India",
        isDefault: true,
      }),
    });
    expect(savedAddress.response.status).toBe(201);
    const addressId = savedAddress.body.addresses[0]._id;
    const editedAddress = await request(`/api/auth/addresses/${addressId}`, {
      method: "PATCH",
      headers: { cookie: customerCookie },
      body: JSON.stringify({
        label: "Work",
        fullName: savedAddress.body.addresses[0].fullName,
        phone: savedAddress.body.addresses[0].phone,
        addressLine1: savedAddress.body.addresses[0].addressLine1,
        addressLine2: savedAddress.body.addresses[0].addressLine2,
        city: savedAddress.body.addresses[0].city,
        state: savedAddress.body.addresses[0].state,
        postalCode: savedAddress.body.addresses[0].postalCode,
        country: savedAddress.body.addresses[0].country,
        isDefault: savedAddress.body.addresses[0].isDefault,
      }),
    });
    expect(editedAddress.response.status).toBe(200);
    expect(editedAddress.body.addresses[0].label).toBe("Work");
    const otherCustomerId = crypto.randomBytes(12).toString("hex");
    const otherEmail = "other-customer-test@example.com";
    const timestamp = new Date().toISOString();
    database.prepare(`
      INSERT INTO users (id, name, email, password_hash, email_verified, created_at, updated_at)
      VALUES (?, ?, ?, ?, 1, ?, ?)
    `).run(otherCustomerId, "Other Customer", otherEmail, bcrypt.hashSync(customerPassword, 4), timestamp, timestamp);
    const otherLogin = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: otherEmail, password: customerPassword }),
    });
    const otherEdit = await request(`/api/auth/addresses/${addressId}`, {
      method: "PATCH",
      headers: { cookie: sessionCookie(otherLogin.response) },
      body: JSON.stringify({
        label: "Stolen",
        fullName: "Other Customer",
        phone: "9876543210",
        addressLine1: "18 Market Road",
        addressLine2: "",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560001",
        country: "India",
        isDefault: true,
      }),
    });
    expect(otherEdit.response.status).toBe(404);

    const unverifiedId = crypto.randomBytes(12).toString("hex");
    const unverifiedEmail = "verify-customer-test@example.com";
    database.prepare(`
      INSERT INTO users (id, name, email, password_hash, email_verified, created_at, updated_at)
      VALUES (?, ?, ?, ?, 0, ?, ?)
    `).run(unverifiedId, "Verify Customer", unverifiedEmail, bcrypt.hashSync(customerPassword, 4), timestamp, timestamp);
    const verificationToken = crypto.randomBytes(32).toString("hex");
    database.prepare("INSERT INTO email_verifications (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
      .run(tokenHash(verificationToken), unverifiedId, new Date(Date.now() + 60_000).toISOString(), timestamp);
    const verified = await request("/api/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token: verificationToken }),
    });
    expect(verified.response.status).toBe(200);
    const replayVerification = await request("/api/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token: verificationToken }),
    });
    expect(replayVerification.response.status).toBe(400);

    const resetToken = crypto.randomBytes(32).toString("hex");
    database.prepare("INSERT INTO password_resets (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
      .run(tokenHash(resetToken), unverifiedId, new Date(Date.now() + 60_000).toISOString(), timestamp);
    const resetBody = {
      token: resetToken,
      password: "ChangedCustomerPass123!",
      confirmPassword: "ChangedCustomerPass123!",
    };
    const reset = await request("/api/auth/reset-password", { method: "POST", body: JSON.stringify(resetBody) });
    expect(reset.response.status).toBe(200);
    const replayReset = await request("/api/auth/reset-password", { method: "POST", body: JSON.stringify(resetBody) });
    expect(replayReset.response.status).toBe(400);
    const verifiedLogin = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: unverifiedEmail, password: "ChangedCustomerPass123!" }),
    });
    expect(verifiedLogin.response.status).toBe(200);
    const passwordChanged = await request("/api/auth/password", {
      method: "PATCH",
      headers: { cookie: sessionCookie(verifiedLogin.response) },
      body: JSON.stringify({
        currentPassword: "ChangedCustomerPass123!",
        newPassword: "SecondCustomerPass123!",
        confirmPassword: "SecondCustomerPass123!",
      }),
    });
    expect(passwordChanged.response.status).toBe(200);
    const invalidatedSession = await request("/api/orders/my-orders", {
      headers: { cookie: sessionCookie(verifiedLogin.response) },
    });
    expect(invalidatedSession.response.status).toBe(401);
  }, 20_000);
});
