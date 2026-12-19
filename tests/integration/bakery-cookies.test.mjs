import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "friends-bakery-cookies-"));
const databasePath = path.join(tempDirectory, "store.sqlite");
const port = 46000 + Math.floor(Math.random() * 8000);
const ownerEmail = "owner-cookie-test@example.com";
const ownerPassword = "InitialOwnerPass123!";
const env = {
  ...process.env,
  SQLITE_DB_PATH: databasePath,
  API_PORT: String(port),
  JWT_SECRET: "integration-test-secret-with-at-least-thirty-two-characters",
  CLIENT_ORIGIN: "http://localhost:3000",
  NODE_ENV: "development",
  RESEND_API_KEY: "",
  EMAIL_FROM_ADDRESS: "",
};
let server;
let serverOutput = "";
let ownerCookie;
const baseUrl = `http://127.0.0.1:${port}`;

function cookieHeader(response) {
  const cookies = typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : [];
  return cookies.map((cookie) => cookie.split(";")[0]).join("; ");
}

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

describe("guest cookies for basket and order lookup", () => {
  beforeAll(async () => {
    const owner = spawnSync(process.execPath, [
      "scripts/create-admin.mjs",
      ownerEmail,
      ownerPassword,
      "Cookie Test Owner",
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
    const ownerLogin = await request("/api/admin/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: ownerEmail, password: ownerPassword }),
    });
    expect(ownerLogin.response.status).toBe(200);
    ownerCookie = cookieHeader(ownerLogin.response);
  });

  afterAll(async () => {
    if (server && server.exitCode === null) {
      server.kill("SIGTERM");
      await new Promise((resolve) => server.once("exit", resolve));
    }
    fs.rmSync(tempDirectory, { recursive: true, force: true });
  });

  it("keeps a guest basket and a looked-up order in first-party cookies", async () => {
    const created = await request("/api/admin/products", {
      method: "POST",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({
        name: "Butter Cookie Tin",
        slug: "butter-cookie-tin",
        description: "A tin of butter cookies baked in Cumbum.",
        category: "Biscuits & Cookies",
        brand: "Friend’s Bakery",
        priceMinor: 25000,
        stockQuantity: 12,
        publicationStatus: "published",
        ingredients: "Wheat flour, butter, sugar",
        allergens: "Wheat, milk",
        occasionTags: ["Everyday"],
      }),
    });
    expect(created.response.status).toBe(201);
    const productId = created.body.product._id;

    const variant = await request(`/api/admin/products/${productId}/variants`, {
      method: "POST",
      headers: { cookie: ownerCookie },
      body: JSON.stringify({
        label: "250 g",
        weightGrams: 250,
        priceMinor: 18000,
        stockQuantity: 6,
        isDefault: true,
      }),
    });
    expect(variant.response.status).toBe(201);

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

    const withoutOption = await request("/api/cart/items", {
      method: "POST",
      body: JSON.stringify({ productId, quantity: 1 }),
    });
    expect(withoutOption.response.status).toBe(400);

    const added = await request("/api/cart/items", {
      method: "POST",
      body: JSON.stringify({
        productId,
        variantId: variant.body.variant.id,
        quantity: 1,
        customization: "Happy birthday",
      }),
    });
    expect(added.response.status).toBe(200);
    const cartCookie = cookieHeader(added.response);
    expect(cartCookie).toContain("friends_bakery_cart=");
    expect(added.body.cart.items[0].variant.label).toBe("250 g");
    expect(added.body.cart.items[0].customization).toBe("Happy birthday");

    const reloaded = await request("/api/cart", { headers: { cookie: cartCookie } });
    expect(reloaded.response.status).toBe(200);
    expect(reloaded.body.cart.items).toHaveLength(1);

    const order = await request("/api/orders", {
      method: "POST",
      headers: { cookie: cartCookie },
      body: JSON.stringify({
        paymentMethod: "cod",
        guestEmail: "guest-cookie@example.com",
        guestName: "Guest Baker",
        shippingAddress: {
          fullName: "Guest Baker",
          phone: "9876543210",
          addressLine1: "12 Main Road",
          city: "Cumbum",
          state: "Andhra Pradesh",
          postalCode: "523333",
          country: "India",
        },
      }),
    });
    expect(order.response.status, JSON.stringify(order.body)).toBe(201);
    const lookupCookie = cookieHeader(order.response);
    expect(lookupCookie).toContain("friends_bakery_order_lookup=");

    const visible = await request(`/api/orders/${order.body.order._id}`, { headers: { cookie: lookupCookie } });
    expect(visible.response.status).toBe(200);
    expect(visible.body.order.orderNumber).toBe(order.body.order.orderNumber);

    const hidden = await request(`/api/orders/${order.body.order._id}`);
    expect(hidden.response.status).toBe(404);

    const found = await request("/api/orders/lookup", {
      method: "POST",
      body: JSON.stringify({
        orderNumber: order.body.order.orderNumber,
        email: "guest-cookie@example.com",
        phone: "3210",
      }),
    });
    expect(found.response.status).toBe(200);
    const foundCookie = cookieHeader(found.response);
    expect(foundCookie).toContain("friends_bakery_order_lookup=");
    const foundOrder = await request(`/api/orders/${found.body.order._id}`, { headers: { cookie: foundCookie } });
    expect(foundOrder.response.status).toBe(200);
  }, 20_000);
});
