import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { awardCollectedOrder, referralError, reverseOrderRewards } from "../../server/rewards.mjs";

let db;
let directory;
let handlers;
const timestamp = "2026-12-20T10:00:00.000Z";
beforeAll(async () => {
  directory = mkdtempSync(path.join(tmpdir(), "bakery-commerce-"));
  process.env.SQLITE_DB_PATH = path.join(directory, "test.sqlite");
  ({ db } = await import("../../server/database.mjs"));
  const { registerCommerceExtras } = await import("../../server/commerce-extras.mjs");
  const { registerRewards } = await import("../../server/rewards.mjs");
  handlers = new Map();
  const app = Object.fromEntries(["get", "post", "patch", "delete"].map((method) =>
    [method, (url, ...callbacks) => handlers.set(method + " " + url, callbacks.at(-1))]));
  const deps = { db, now: () => timestamp, newId: () => "abcdef123456abcdef123456", requireAuth: () => {}, orderFromRow: (r) => r };
  registerCommerceExtras(app, deps);
  registerRewards(app, deps);
  const user = db.prepare("INSERT INTO users(id,name,email,password_hash,created_at,updated_at) VALUES (?,?,?,?,?,?)");
  user.run("owner", "Owner", "owner@example.test", "fixture", timestamp, timestamp);
  user.run("buyer", "Buyer", "buyer@example.test", "fixture", timestamp, timestamp);
});
afterAll(() => {
  db?.close();
  if (directory) rmSync(directory, { recursive: true, force: true });
  delete process.env.SQLITE_DB_PATH;
});
function call(route, request = {}) {
  let body; let status = 200;
  const response = { status(n) { status = n; return this; }, json(value) { body = value; return this; } };
  handlers.get(route)(request, response);
  return { status, body };
}
describe("commerce tools", () => {
  it("issues a referral and a redeemable gift voucher", () => {
    const referral = call("post /api/customer/rewards/referral", { user: { id: "owner" } });
    expect(referral.body.code).toMatch(/^FRIEND-/);
    expect(referralError(db, referral.body.code, "buyer")).toBe("");
    const gift = call("post /api/admin/gift-cards", { body: { valueMinor: 50000 } });
    expect(gift.body.valueMinor).toBe(50000);
    expect(db.prepare("SELECT minimum_subtotal_minor, max_redemptions FROM coupons WHERE code = ?").get(gift.body.code))
      .toMatchObject({ minimum_subtotal_minor: 50000, max_redemptions: 1 });
  });
  it("records and reverses collected-order points once", () => {
    const code = db.prepare("SELECT code FROM reward_vouchers WHERE kind = 'referral'").get().code;
    const order = { id: "order1", user: "buyer", totalMinor: 25000, orderNumber: "FB-1", couponCode: code };
    awardCollectedOrder(db, order, timestamp);
    awardCollectedOrder(db, order, timestamp);
    expect(db.prepare("SELECT SUM(points) AS total FROM reward_ledger WHERE user_id = 'buyer'").get().total).toBe(25);
    expect(db.prepare("SELECT SUM(points) AS total FROM reward_ledger WHERE user_id = 'owner'").get().total).toBe(100);
    reverseOrderRewards(db, order.id, timestamp);
    expect(db.prepare("SELECT SUM(points) AS total FROM reward_ledger WHERE user_id = 'buyer'").get().total).toBe(0);
  });
  it("exports each commerce report as CSV", () => {
    for (const kind of ["sales", "orders", "inventory", "adjustments", "customers", "bestSellers", "exchanges"]) {
      let filename; let csv;
      const response = {
        type() { return this; },
        attachment(name) { filename = name; return this; },
        send(value) { csv = value; return this; },
      };
      handlers.get("get /api/admin/commerce-reports")({ query: { period: "month", format: "csv", kind } }, response);
      expect(filename).toBe(`${kind}-month.csv`);
      expect(csv).toMatch(/^"/);
    }
  });
  it("stores newsletter consent and produces sales reports", () => {
    expect(call("post /api/newsletter", { body: { email: "reader@example.test", consent: true } }).status).toBe(200);
    expect(db.prepare("SELECT COUNT(*) AS count FROM newsletter_subscriptions").get().count).toBe(1);
    const report = call("get /api/admin/commerce-reports", { query: { period: "month" } });
    expect(report.body).toHaveProperty("inventory");
    expect(report.body).toHaveProperty("rows");
  });
});
