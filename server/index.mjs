import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import multer from "multer";
import { z } from "zod";
import {
  addressFromRow,
  cartFromRows,
  createProduct,
  db,
  guestCartFromRows,
  newId,
  now,
  orderFromRow,
  productFromRow,
  updateProduct,
  userFromRow,
} from "./database.mjs";
import { clearSessionCookie, optionalAuth, requireAdmin, requireAuth, requireSuperAdmin, setSessionCookie } from "./auth.mjs";
import { hashPassword, verifyAndUpgradePassword } from "./passwords.mjs";
import {
  getCloudinary,
  getRazorpay,
  hasCloudinaryConfig,
  sendAdminPasswordResetEmail,
  sendCustomerEmail,
  verifyRazorpaySignature,
  verifyWebhookSignature,
} from "./providers.mjs";
import { findZoneForPostalCode, recordAudit, slotCapacityUsed } from "./bakery-schema.mjs";
import { registerBakeryRoutes } from "./bakery-routes.mjs";
import { notifyOrderEvent } from "./notifications.mjs";
import { canTransitionFulfilment, fulfilmentLabels } from "./order-machine.mjs";
import { rankCatalogue } from "./search.mjs";
import { registerCommerceExtras } from "./commerce-extras.mjs";
import { awardCollectedOrder, referralError, registerRewards, reverseOrderRewards } from "./rewards.mjs";

const app = express();
const port = Number(process.env.API_PORT || 4000);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(__dirname, "../client/dist");
const localMediaDirectory = path.resolve(process.env.LOCAL_MEDIA_DIR || path.resolve(__dirname, "../data/uploads"));
const isProduction = process.env.NODE_ENV === "production";
fs.mkdirSync(localMediaDirectory, { recursive: true });

app.disable("x-powered-by");
app.set("trust proxy", isProduction ? 1 : false);
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  contentSecurityPolicy: isProduction ? {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      "img-src": ["'self'", "data:", "https://res.cloudinary.com"],
      "script-src": ["'self'", "https://checkout.razorpay.com"],
      "frame-src": ["'self'", "https://api.razorpay.com", "https://checkout.razorpay.com"],
      "connect-src": ["'self'", "https://api.razorpay.com"],
    },
  } : false,
}));
app.use(cors({
  origin: process.env.CLIENT_ORIGIN || "http://localhost:3000",
  credentials: true,
}));
app.use(cookieParser());
app.use("/api", (_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});
app.use("/api", rateLimit({
  windowMs: 60_000,
  limit: 120,
  standardHeaders: "draft-8",
  legacyHeaders: false,
}));

const guestCartCookieName = "friends_bakery_cart";
const orderLookupCookieName = "friends_bakery_order_lookup";
const guestCartMaxAgeMs = 30 * 24 * 60 * 60 * 1000;
const guestCartCookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: isProduction,
  path: "/",
  maxAge: guestCartMaxAgeMs,
};

function existingGuestCartHash(request) {
  const timestamp = now();
  db.prepare("DELETE FROM guest_cart_sessions WHERE expires_at <= ?").run(timestamp);
  const token = request.cookies?.[guestCartCookieName] || "";
  if (!/^[a-f\d]{64}$/i.test(token)) return null;
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  return db.prepare("SELECT token_hash FROM guest_cart_sessions WHERE token_hash = ? AND expires_at > ?")
    .get(tokenHash, timestamp)?.token_hash || null;
}

function touchGuestCart(request, response, tokenHash) {
  if (!tokenHash) return null;
  const timestamp = now();
  db.prepare("UPDATE guest_cart_sessions SET updated_at = ?, expires_at = ? WHERE token_hash = ?")
    .run(timestamp, new Date(Date.now() + guestCartMaxAgeMs).toISOString(), tokenHash);
  response.cookie(guestCartCookieName, request.cookies[guestCartCookieName], guestCartCookieOptions);
  return tokenHash;
}

function getOrCreateGuestCartHash(request, response) {
  const timestamp = now();
  const existingHash = existingGuestCartHash(request);
  if (existingHash) return touchGuestCart(request, response, existingHash);

  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + guestCartMaxAgeMs).toISOString();
  db.prepare("INSERT INTO guest_cart_sessions (token_hash, created_at, updated_at, expires_at) VALUES (?, ?, ?, ?)")
    .run(tokenHash, timestamp, timestamp, expiresAt);
  response.cookie(guestCartCookieName, token, guestCartCookieOptions);
  return tokenHash;
}

function clearGuestCartCookie(response) {
  response.clearCookie(guestCartCookieName, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
  });
}

function mergeGuestCartIntoUser(tokenHash, userId) {
  if (!tokenHash) return;
  const guestItems = db.prepare("SELECT product_id, variant_id, quantity, customization FROM guest_cart_items WHERE token_hash = ?")
    .all(tokenHash);
  const timestamp = now();
  db.transaction(() => {
    if (guestItems.length) {
      db.prepare("INSERT INTO carts (user_id, updated_at) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET updated_at = excluded.updated_at")
        .run(userId, timestamp);
    }
    for (const item of guestItems) {
      const variantId = item.variant_id || "";
      const product = db.prepare("SELECT stock_quantity, publication_status FROM products WHERE id = ?")
        .get(item.product_id);
      if (!product || product.publication_status !== "published") continue;
      const variant = variantId
        ? db.prepare("SELECT stock_quantity FROM product_variants WHERE id = ? AND product_id = ?").get(variantId, item.product_id)
        : null;
      const available = variant ? variant.stock_quantity : product.stock_quantity;
      if (available < 1) continue;
      const current = db.prepare("SELECT quantity FROM cart_items WHERE user_id = ? AND product_id = ? AND variant_id = ?")
        .get(userId, item.product_id, variantId)?.quantity || 0;
      const quantity = Math.min(99, available, current + item.quantity);
      db.prepare(`
        INSERT INTO cart_items (user_id, product_id, variant_id, quantity, customization) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(user_id, product_id, variant_id) DO UPDATE SET quantity = excluded.quantity, customization = excluded.customization
      `).run(userId, item.product_id, variantId, quantity, item.customization || "");
    }
    db.prepare("DELETE FROM guest_cart_sessions WHERE token_hash = ?").run(tokenHash);
  })();
}

// New orders are cash on delivery only. Historical order records remain available.
app.use("/api/payments", (_request, response) => response.status(410).json({ message: "Online payments are unavailable. Use cash on delivery." }));

app.post("/api/payments/razorpay/webhook", express.raw({ type: "application/json", limit: "256kb" }), async (request, response, next) => {
  try {
    const signature = request.header("x-razorpay-signature") || "";
    if (!verifyWebhookSignature(request.body, signature)) {
      return response.status(400).json({ message: "Invalid payment webhook signature." });
    }
    const event = JSON.parse(request.body.toString("utf8"));
    if (event.event === "payment.captured") {
      const payment = event.payload?.payment?.entity;
      if (payment?.order_id) {
        const timestamp = now();
        const update = db.prepare(`
          UPDATE orders SET status = 'paid', payment_status = 'paid', payment_id = ?, updated_at = ?
          WHERE payment_order_id = ? AND status = 'pending_payment' AND reservation_expires_at > ?
        `).run(payment.id, timestamp, payment.order_id, timestamp);
        const row = update.changes
          ? db.prepare("SELECT * FROM orders WHERE payment_order_id = ?").get(payment.order_id)
          : null;
        const order = orderFromRow(row, { withUser: true });
        if (order) {
          await notifyOrderEvent(db, order, "paid");
        }
      }
    }
    response.json({ received: true });
  } catch (error) {
    next(error);
  }
});

app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_request, response, next) => {
  try {
    db.prepare("SELECT 1").get();
  } catch (error) {
    return next(error);
  }
  const lastBackup = db.prepare("SELECT created_at, path, bytes FROM backup_runs ORDER BY created_at DESC LIMIT 1").get();
  response.status(200).json({
    status: "ok",
    database: "connected",
    runtime: process.env.ELECTRON_RUN === "1" ? "desktop" : "api",
    providers: {
      cloudinary: hasCloudinaryConfig(),
      razorpay: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      email: Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM_ADDRESS),
      customerEmailVerification: Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM_ADDRESS),
    },
    backups: {
      lastBackupAt: lastBackup?.created_at || null,
      lastBackupBytes: lastBackup?.bytes || null,
    },
  });
});

app.use("/api/auth", rateLimit({
  windowMs: 15 * 60_000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
}));

const credentialsSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(128),
  name: z.string().trim().max(120).optional().default(""),
});

function getStoreSetting(key, fallback) {
  const row = db.prepare("SELECT value_json FROM store_settings WHERE key = ?").get(key);
  if (!row) return fallback;
  return JSON.parse(row.value_json);
}

function saveStoreSetting(key, value) {
  db.prepare(`
    INSERT INTO store_settings (key, value_json, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
  `).run(key, JSON.stringify(value), now());
}

function defaultWebsiteSettings() {
  return {
    email: process.env.PUBLIC_CONTACT_EMAIL || "",
    phone: process.env.PUBLIC_CONTACT_PHONE || "9491010491",
    address: process.env.PUBLIC_CONTACT_ADDRESS || "RTC Bus Stand, Cumbum, Andhra Pradesh - 523333",
    instagram: process.env.PUBLIC_INSTAGRAM_URL || "https://instagram.com/friendsbakery.shop",
    facebook: process.env.PUBLIC_FACEBOOK_URL || "",
  };
}

function defaultPolicySettings() {
  return { shipping: "", returns: "", privacy: "", terms: "" };
}

function resolveCoupon(code, subtotalMinor) {
  const normalizedCode = String(code || "").trim().toUpperCase();
  if (!normalizedCode) return { coupon: null, discountMinor: 0 };
  const coupon = db.prepare("SELECT * FROM coupons WHERE code = ? COLLATE NOCASE").get(normalizedCode);
  if (!coupon || !coupon.active || (coupon.expires_at && coupon.expires_at <= now())
    || (coupon.max_redemptions !== null && coupon.redemption_count >= coupon.max_redemptions)
    || subtotalMinor < coupon.minimum_subtotal_minor) {
    return { coupon: null, discountMinor: 0 };
  }
  const rawDiscount = coupon.discount_type === "percent"
    ? Math.floor(subtotalMinor * coupon.discount_value / 100)
    : coupon.discount_value;
  const discountMinor = Math.min(subtotalMinor, coupon.maximum_discount_minor === null
    ? rawDiscount
    : Math.min(rawDiscount, coupon.maximum_discount_minor));
  return { coupon, discountMinor };
}

function calculateCheckoutQuote(items, couponCode = "", { postalCode } = {}) {
  const subtotalMinor = items.reduce((sum, item) => sum + item.product.priceMinor * item.quantity, 0);
  const { coupon, discountMinor } = resolveCoupon(couponCode, subtotalMinor);
  const shipping = getStoreSetting("shipping", { configured: false, flatMinor: 0, freeThresholdMinor: null });
  const tax = getStoreSetting("tax", { configured: false, rateBps: 0 });
  const activeZoneCount = db.prepare("SELECT COUNT(*) AS count FROM delivery_zones WHERE active = 1").get().count;
  const zone = postalCode ? findZoneForPostalCode(db, postalCode) : null;
  const unserviceable = activeZoneCount > 0 && Boolean(postalCode) && !zone;
  const belowMinimum = Boolean(zone && subtotalMinor < zone.minimumSubtotalMinor);
  const configured = Boolean(shipping.configured && tax.configured) && !unserviceable && !belowMinimum;
  let shippingMinor = 0;
  if (shipping.configured && !unserviceable) {
    if (shipping.freeThresholdMinor !== null && subtotalMinor >= shipping.freeThresholdMinor) shippingMinor = 0;
    else if (zone) shippingMinor = zone.feeMinor;
    else shippingMinor = shipping.flatMinor;
  }
  const taxableMinor = Math.max(0, subtotalMinor - discountMinor + shippingMinor);
  const taxMinor = tax.configured ? Math.round(taxableMinor * tax.rateBps / 10_000) : 0;
  return {
    configured,
    unserviceable,
    belowMinimum,
    zone,
    subtotalMinor,
    discountMinor,
    couponCode: coupon?.code || "",
    shippingMinor,
    taxMinor,
    totalMinor: subtotalMinor - discountMinor + shippingMinor + taxMinor,
    shipping,
    tax,
  };
}

function restoreLineStock(item) {
  const timestamp = now();
  if (item.variant_id) {
    db.prepare("UPDATE product_variants SET stock_quantity = stock_quantity + ?, updated_at = ? WHERE id = ?")
      .run(item.quantity, timestamp, item.variant_id);
  } else if (item.product_id) {
    db.prepare("UPDATE products SET stock_quantity = stock_quantity + ?, updated_at = ? WHERE id = ?")
      .run(item.quantity, timestamp, item.product_id);
  }
}

async function findOrCreateGuestUser({ email, name, phone }) {
  const normalized = email.toLowerCase();
  const existing = db.prepare("SELECT * FROM users WHERE email = ?").get(normalized);
  if (existing) return existing;
  const id = newId();
  const timestamp = now();
  const passwordHash = await hashPassword(crypto.randomBytes(24).toString("base64url"));
  db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, phone, email_verified, is_guest, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'customer', ?, 1, 1, ?, ?)
  `).run(id, name, normalized, passwordHash, phone, timestamp, timestamp);
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id);
}

function setOrderLookupCookie(response, token) {
  response.cookie(orderLookupCookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

function orderAccessible(request, row) {
  if (!row) return false;
  if (request.user && (request.user.id === row.user_id || ["admin", "super_admin"].includes(request.user.role))) return true;
  const token = request.cookies?.[orderLookupCookieName] || "";
  if (!/^[a-f\d]{64}$/i.test(token) || !row.lookup_token_hash) return false;
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  return tokenHash === row.lookup_token_hash;
}

app.post("/api/auth/register", async (request, response) => {
  const parsed = credentialsSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Valid email, name, and password (8+ characters) are required." });
  const email = parsed.data.email.toLowerCase();
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) return response.status(409).json({ message: "An account with this email already exists." });
  const emailVerificationConfigured = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM_ADDRESS);
  const passwordHash = await hashPassword(parsed.data.password);
  const id = newId();
  const timestamp = now();
  const rawToken = emailVerificationConfigured ? crypto.randomBytes(32).toString("hex") : null;
  const tokenHash = rawToken && crypto.createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = emailVerificationConfigured && new Date(Date.now() + 24 * 60 * 60_000).toISOString();
  try {
    db.transaction(() => {
      db.prepare("INSERT INTO users (id, name, email, password_hash, email_verified, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .run(id, parsed.data.name, email, passwordHash, Number(!emailVerificationConfigured), timestamp, timestamp);
      if (tokenHash && expiresAt) {
        db.prepare("INSERT INTO email_verifications (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
          .run(tokenHash, id, expiresAt, timestamp);
      }
    })();
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return response.status(409).json({ message: "An account with this email already exists." });
    }
    throw error;
  }
  if (!emailVerificationConfigured || !rawToken) {
    return response.status(201).json({ message: "Account created. You can now sign in." });
  }
  const appUrl = (process.env.PUBLIC_APP_URL || process.env.CLIENT_ORIGIN || "http://localhost:3000").replace(/\/+$/, "");
  const verifyUrl = new URL("/verify-email", appUrl);
  verifyUrl.searchParams.set("token", rawToken);
  try {
    await sendCustomerEmail({
      to: email,
      subject: "Verify your Friend’s Bakery account",
      message: "Confirm your email address to activate your Friend’s Bakery account.",
      actionUrl: verifyUrl.toString(),
      actionLabel: "Verify email address",
    });
  } catch (error) {
    db.prepare("DELETE FROM users WHERE id = ?").run(id);
    throw error;
  }
  response.status(201).json({ message: "Account created. Check your email to verify your address before signing in." });
});

app.post("/api/auth/verify-email", (request, response) => {
  const parsed = z.object({ token: z.string().regex(/^[a-f\d]{64}$/i) }).safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "A valid verification link is required." });
  const tokenHash = crypto.createHash("sha256").update(parsed.data.token).digest("hex");
  const timestamp = now();
  const verifyEmail = db.transaction(() => {
    const row = db.prepare("SELECT user_id FROM email_verifications WHERE token_hash = ? AND expires_at > ?")
      .get(tokenHash, timestamp);
    if (!row) return false;
    db.prepare("UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?").run(timestamp, row.user_id);
    db.prepare("DELETE FROM email_verifications WHERE user_id = ?").run(row.user_id);
    return true;
  });
  if (!verifyEmail.immediate()) return response.status(400).json({ message: "This verification link is invalid or expired." });
  response.json({ message: "Email verified. You can now sign in." });
});

app.post("/api/auth/forgot-password", async (request, response) => {
  const parsed = z.object({ email: z.string().email().max(254) }).safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Enter a valid email address." });
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM_ADDRESS) {
    return response.status(503).json({ message: "Customer password reset email delivery is not configured." });
  }
  const genericMessage = "If this email belongs to a verified customer account, reset instructions will be sent.";
  const row = db.prepare("SELECT id, email FROM users WHERE email = ? AND role = 'customer' AND email_verified = 1")
    .get(parsed.data.email.toLowerCase());
  if (!row) return response.status(202).json({ message: genericMessage });
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const timestamp = now();
  const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
  db.transaction(() => {
    db.prepare("DELETE FROM password_resets WHERE expires_at <= ? OR user_id = ?").run(timestamp, row.id);
    db.prepare("INSERT INTO password_resets (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
      .run(tokenHash, row.id, expiresAt, timestamp);
  })();
  const appUrl = (process.env.PUBLIC_APP_URL || process.env.CLIENT_ORIGIN || "http://localhost:3000").replace(/\/+$/, "");
  const resetUrl = new URL("/reset-password", appUrl);
  resetUrl.searchParams.set("token", rawToken);
  try {
    await sendCustomerEmail({
      to: row.email,
      subject: "Reset your Friend’s Bakery password",
      message: "A password reset was requested for your account. This link expires in 15 minutes and can only be used once.",
      actionUrl: resetUrl.toString(),
      actionLabel: "Reset password",
    });
  } catch (error) {
    db.prepare("DELETE FROM password_resets WHERE token_hash = ?").run(tokenHash);
    throw error;
  }
  response.status(202).json({ message: genericMessage });
});

app.post("/api/auth/reset-password", async (request, response) => {
  const parsed = z.object({
    token: z.string().regex(/^[a-f\d]{64}$/i),
    password: z.string().min(12).max(128),
    confirmPassword: z.string().min(12).max(128),
  }).refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  }).safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Enter matching passwords with at least 12 characters." });
  const passwordHash = await hashPassword(parsed.data.password);
  const tokenHash = crypto.createHash("sha256").update(parsed.data.token).digest("hex");
  const timestamp = now();
  const resetPassword = db.transaction(() => {
    const reset = db.prepare(`
      SELECT r.user_id FROM password_resets r
      JOIN users u ON u.id = r.user_id
      WHERE r.token_hash = ? AND r.expires_at > ? AND u.role = 'customer' AND u.email_verified = 1
    `).get(tokenHash, timestamp);
    if (!reset) return false;
    db.prepare("UPDATE users SET password_hash = ?, auth_version = auth_version + 1, updated_at = ? WHERE id = ?")
      .run(passwordHash, timestamp, reset.user_id);
    db.prepare("DELETE FROM password_resets WHERE user_id = ?").run(reset.user_id);
    return true;
  });
  if (!resetPassword.immediate()) return response.status(400).json({ message: "This reset link is invalid, expired, or already used." });
  response.json({ message: "Password updated. Sign in with your new password." });
});

app.post("/api/auth/login", async (request, response) => {
  const parsed = credentialsSchema.pick({ email: true, password: true }).safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Enter a valid email and password." });
  const row = db.prepare("SELECT * FROM users WHERE email = ?").get(parsed.data.email.toLowerCase());
  const user = userFromRow(row, { includePassword: true });
  if (!user || row.role !== "customer" || !(await verifyAndUpgradePassword(user.id, user.passwordHash, parsed.data.password))) {
    return response.status(401).json({ message: "Invalid email or password." });
  }
  if (!row.email_verified) return response.status(403).json({ message: "Verify your email address before signing in." });
  mergeGuestCartIntoUser(existingGuestCartHash(request), user.id);
  setSessionCookie(response, user.id, row.auth_version);
  clearGuestCartCookie(response);
  response.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

app.get("/api/auth/me", requireAuth, (request, response) => {
  response.json({ user: request.user });
});
app.get("/api/auth/profile", requireAuth, async (request, response) => {
  const user = userFromRow(db.prepare("SELECT * FROM users WHERE id = ?").get(request.user.id), { includeAddresses: true });
  response.json({ user });
});
app.patch("/api/auth/profile", requireAuth, async (request, response) => {
  const parsed = z.object({
    name: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().max(20).optional(),
    marketingConsent: z.boolean().optional(),
  }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Profile details are invalid." });
  const fields = { name: "name", phone: "phone", marketingConsent: "marketing_consent" };
  const updates = Object.entries(parsed.data);
  if (updates.length) {
    db.prepare(`UPDATE users SET ${updates.map(([field]) => `${fields[field]} = ?`).join(", ")}, updated_at = ? WHERE id = ?`)
      .run(...updates.map(([field, value]) => field === "marketingConsent" ? Number(value) : value), now(), request.user.id);
  }
  const user = userFromRow(db.prepare("SELECT * FROM users WHERE id = ?").get(request.user.id));
  response.json({ user });
});
app.patch("/api/auth/password", requireAuth, async (request, response) => {
  const parsed = z.object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(12).max(128),
    confirmPassword: z.string().min(12).max(128),
  }).refine((value) => value.newPassword === value.confirmPassword && value.currentPassword !== value.newPassword, {
    path: ["confirmPassword"],
    message: "Choose a new password and confirm it.",
  }).safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Enter your current password and a matching new password with at least 12 characters." });
  const row = db.prepare("SELECT password_hash FROM users WHERE id = ? AND role = 'customer' AND is_active = 1").get(request.user.id);
  if (!row || !(await verifyAndUpgradePassword(request.user.id, row.password_hash, parsed.data.currentPassword))) {
    return response.status(401).json({ message: "Current password is incorrect." });
  }
  const passwordHash = await hashPassword(parsed.data.newPassword);
  const timestamp = now();
  db.transaction(() => {
    db.prepare("UPDATE users SET password_hash = ?, auth_version = auth_version + 1, updated_at = ? WHERE id = ?")
      .run(passwordHash, timestamp, request.user.id);
    db.prepare("DELETE FROM password_resets WHERE user_id = ?").run(request.user.id);
  })();
  const authVersion = db.prepare("SELECT auth_version FROM users WHERE id = ?").get(request.user.id).auth_version;
  setSessionCookie(response, request.user.id, authVersion);
  response.json({ message: "Password updated." });
});
app.post("/api/auth/addresses", requireAuth, async (request, response) => {
  const parsed = z.object({
    label: z.string().trim().max(40).optional().default("Home"),
    fullName: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(8).max(20),
    addressLine1: z.string().trim().min(4).max(200),
    addressLine2: z.string().trim().max(200).optional().default(""),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    postalCode: z.string().trim().min(4).max(12),
    country: z.string().trim().default("India"),
    isDefault: z.boolean().optional().default(false),
  }).safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Address details are invalid." });
  const insertAddress = db.transaction(() => {
    if (parsed.data.isDefault) db.prepare("UPDATE addresses SET is_default = 0 WHERE user_id = ?").run(request.user.id);
    const timestamp = now();
    const isDefault = Boolean(parsed.data.isDefault || !db.prepare("SELECT 1 FROM addresses WHERE user_id = ? AND is_default = 1").get(request.user.id));
    db.prepare(`
      INSERT INTO addresses
        (id, user_id, label, full_name, phone, address_line1, address_line2, city, state, postal_code, country, is_default, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(newId(), request.user.id, parsed.data.label, parsed.data.fullName, parsed.data.phone,
      parsed.data.addressLine1, parsed.data.addressLine2, parsed.data.city, parsed.data.state,
      parsed.data.postalCode, parsed.data.country, Number(isDefault), timestamp, timestamp);
  });
  insertAddress();
  const addresses = db.prepare("SELECT * FROM addresses WHERE user_id = ? ORDER BY created_at DESC")
    .all(request.user.id).map(addressFromRow);
  response.status(201).json({ addresses });
});
app.patch("/api/auth/addresses/:addressId", requireAuth, async (request, response) => {
  if (!/^[a-f\d]{24}$/i.test(request.params.addressId)) return response.status(400).json({ message: "Invalid address ID." });
  const parsed = z.object({
    label: z.string().trim().min(1).max(40),
    fullName: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(8).max(20),
    addressLine1: z.string().trim().min(4).max(200),
    addressLine2: z.string().trim().max(200).default(""),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    postalCode: z.string().trim().min(4).max(12),
    country: z.string().trim().min(2).max(80),
    isDefault: z.boolean(),
  }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Address details are invalid." });
  const updateAddress = db.transaction(() => {
    if (parsed.data.isDefault) db.prepare("UPDATE addresses SET is_default = 0 WHERE user_id = ?").run(request.user.id);
    const updated = db.prepare(`
      UPDATE addresses SET label = ?, full_name = ?, phone = ?, address_line1 = ?, address_line2 = ?,
        city = ?, state = ?, postal_code = ?, country = ?, is_default = ?, updated_at = ?
      WHERE id = ? AND user_id = ?
    `).run(parsed.data.label, parsed.data.fullName, parsed.data.phone, parsed.data.addressLine1,
      parsed.data.addressLine2, parsed.data.city, parsed.data.state, parsed.data.postalCode,
      parsed.data.country, Number(parsed.data.isDefault), now(), request.params.addressId, request.user.id);
    if (updated.changes && !db.prepare("SELECT 1 FROM addresses WHERE user_id = ? AND is_default = 1").get(request.user.id)) {
      db.prepare("UPDATE addresses SET is_default = 1, updated_at = ? WHERE id = ? AND user_id = ?")
        .run(now(), request.params.addressId, request.user.id);
    }
    return updated;
  });
  if (!updateAddress.immediate().changes) return response.status(404).json({ message: "Address not found." });
  const addresses = db.prepare("SELECT * FROM addresses WHERE user_id = ? ORDER BY created_at DESC")
    .all(request.user.id).map(addressFromRow);
  response.json({ addresses });
});
app.delete("/api/auth/addresses/:addressId", requireAuth, async (request, response) => {
  if (!/^[a-f\d]{24}$/i.test(request.params.addressId)) return response.status(400).json({ message: "Invalid address ID." });
  db.prepare("DELETE FROM addresses WHERE id = ? AND user_id = ?").run(request.params.addressId, request.user.id);
  let addresses = db.prepare("SELECT * FROM addresses WHERE user_id = ? ORDER BY created_at DESC")
    .all(request.user.id);
  if (!addresses.some((address) => address.is_default) && addresses.length) {
    db.prepare("UPDATE addresses SET is_default = 1, updated_at = ? WHERE id = ? AND user_id = ?")
      .run(now(), addresses[0].id, request.user.id);
    addresses = db.prepare("SELECT * FROM addresses WHERE user_id = ? ORDER BY created_at DESC")
      .all(request.user.id);
  }
  addresses = addresses.map(addressFromRow);
  response.json({ addresses });
});

app.post("/api/auth/logout", (_request, response) => {
  clearSessionCookie(response);
  response.json({ success: true });
});

app.use("/api/admin/auth", rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
}));

app.post("/api/admin/auth/login", async (request, response) => {
  const parsed = credentialsSchema.pick({ email: true, password: true }).safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Enter a valid admin email and password." });
  const row = db.prepare("SELECT * FROM users WHERE email = ?").get(parsed.data.email.toLowerCase());
  if (!row || row.role !== "admin" || !row.is_active || !(await verifyAndUpgradePassword(row.id, row.password_hash, parsed.data.password))) {
    return response.status(401).json({ message: "Invalid admin email or password." });
  }
  const user = userFromRow(row);
  setSessionCookie(response, user.id, row.auth_version);
  response.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

app.post("/api/admin/auth/forgot-password", async (request, response) => {
  const parsed = z.object({ email: z.string().email().max(254) }).safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Enter a valid email address." });
  const emailConfigured = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM_ADDRESS);
  if (!emailConfigured && isProduction) {
    return response.status(503).json({ message: "Admin password reset email delivery is not configured." });
  }

  const genericMessage = emailConfigured
    ? "If this email belongs to an admin account, reset instructions will be sent."
    : "If this email belongs to an admin account, a reset link is shown below. It expires in 15 minutes.";
  const row = db.prepare("SELECT id, email FROM users WHERE email = ? AND role = 'admin' AND is_active = 1")
    .get(parsed.data.email.toLowerCase());
  if (!row) return response.status(202).json({ message: genericMessage });

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const timestamp = now();
  const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
  db.transaction(() => {
    db.prepare("DELETE FROM admin_password_resets WHERE expires_at <= ? OR user_id = ?").run(timestamp, row.id);
    db.prepare("INSERT INTO admin_password_resets (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
      .run(tokenHash, row.id, expiresAt, timestamp);
  })();

  const appUrl = (process.env.PUBLIC_APP_URL || process.env.CLIENT_ORIGIN || "http://localhost:3000").replace(/\/+$/, "");
  const resetUrl = new URL("/admin/reset-password", appUrl);
  resetUrl.searchParams.set("token", rawToken);
  if (!emailConfigured) {
    console.info(`Admin password reset link for ${row.email}: ${resetUrl}`);
    return response.status(202).json({
      message: "Email is not configured on this server, so the reset link is shown here. It expires in 15 minutes.",
      resetUrl: resetUrl.toString(),
    });
  }
  try {
    await sendAdminPasswordResetEmail({ to: row.email, resetUrl: resetUrl.toString() });
  } catch (error) {
    db.prepare("DELETE FROM admin_password_resets WHERE token_hash = ?").run(tokenHash);
    console.error("Admin password reset email could not be delivered:", error.message);
    return response.status(503).json({ message: "The reset email could not be sent. Try again in a few minutes." });
  }
  response.status(202).json({ message: genericMessage });
});

app.post("/api/admin/auth/reset-password", async (request, response) => {
  const parsed = z.object({
    token: z.string().regex(/^[a-f\d]{64}$/i),
    password: z.string().min(12).max(128),
    confirmPassword: z.string().min(12).max(128),
  }).refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  }).safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Enter matching passwords with at least 12 characters." });

  const passwordHash = await hashPassword(parsed.data.password);
  const tokenHash = crypto.createHash("sha256").update(parsed.data.token).digest("hex");
  const timestamp = now();
  const resetPassword = db.transaction(() => {
    const reset = db.prepare(`
      SELECT r.user_id FROM admin_password_resets r
      JOIN users u ON u.id = r.user_id
      WHERE r.token_hash = ? AND r.expires_at > ? AND u.role = 'admin' AND u.is_active = 1
    `).get(tokenHash, timestamp);
    if (!reset) return false;
    db.prepare("UPDATE users SET password_hash = ?, auth_version = auth_version + 1, updated_at = ? WHERE id = ?")
      .run(passwordHash, timestamp, reset.user_id);
    db.prepare("DELETE FROM admin_password_resets WHERE user_id = ?").run(reset.user_id);
    return true;
  });
  if (!resetPassword.immediate()) return response.status(400).json({ message: "This reset link is invalid, expired, or already used." });
  response.json({ success: true, message: "Password updated. Sign in with your new password." });
});

app.patch("/api/admin/auth/password", requireAuth, requireAdmin, async (request, response) => {
  const parsed = z.object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(12).max(128),
    confirmPassword: z.string().min(12).max(128),
  }).refine((value) => value.newPassword === value.confirmPassword && value.currentPassword !== value.newPassword, {
    path: ["confirmPassword"],
    message: "Choose a new password and confirm it.",
  }).safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Enter your current password and a matching new password with at least 12 characters." });

  const row = db.prepare("SELECT password_hash FROM users WHERE id = ? AND is_active = 1").get(request.user.id);
  if (!row || !(await verifyAndUpgradePassword(request.user.id, row.password_hash, parsed.data.currentPassword))) {
    return response.status(401).json({ message: "Current password is incorrect." });
  }
  const passwordHash = await hashPassword(parsed.data.newPassword);
  const timestamp = now();
  db.transaction(() => {
    db.prepare("UPDATE users SET password_hash = ?, auth_version = auth_version + 1, updated_at = ? WHERE id = ?")
      .run(passwordHash, timestamp, request.user.id);
    db.prepare("DELETE FROM admin_password_resets WHERE user_id = ?").run(request.user.id);
  })();
  const authVersion = db.prepare("SELECT auth_version FROM users WHERE id = ?").get(request.user.id).auth_version;
  setSessionCookie(response, request.user.id, authVersion);
  response.json({ success: true, message: "Password updated." });
});

function getMerchandisingProducts(orderBy, limit = 8, soldOnly = false) {
  return db.prepare(`
    SELECT p.*, COALESCE(SUM(CASE WHEN o.status IN ('paid', 'processing', 'shipped', 'delivered') THEN oi.quantity ELSE 0 END), 0) AS units_sold
    FROM products p
    LEFT JOIN order_items oi ON oi.product_id = p.id
    LEFT JOIN orders o ON o.id = oi.order_id
    WHERE p.publication_status = 'published'
    GROUP BY p.id
    ${soldOnly ? "HAVING units_sold > 0" : ""}
    ORDER BY ${orderBy}
    LIMIT ?
  `).all(limit).map(productFromRow);
}

app.get("/api/storefront", async (_request, response) => {
  const categories = db.prepare(`
    SELECT DISTINCT category FROM products WHERE publication_status = 'published'
    ORDER BY category COLLATE NOCASE
  `).all().map((row) => row.category);
  const featured = db.prepare("SELECT * FROM products WHERE publication_status = 'published' ORDER BY CASE WHEN tags_json LIKE '%featured%' THEN 0 ELSE 1 END, created_at DESC LIMIT 8")
    .all().map(productFromRow);
  const bestSellers = getMerchandisingProducts("units_sold DESC, p.created_at DESC", 8, true);
  const newArrivals = getMerchandisingProducts("p.created_at DESC");
  const offers = db.prepare("SELECT * FROM products WHERE publication_status = 'published' AND compare_at_price_minor > price_minor ORDER BY created_at DESC LIMIT 8")
    .all().map(productFromRow);
  const banners = db.prepare("SELECT id, image_url AS imageUrl, alt, href FROM store_banners WHERE is_active = 1 ORDER BY position, created_at DESC")
    .all();
  const occasions = [...new Set(db.prepare("SELECT occasion_tags_json FROM products WHERE publication_status = 'published'")
    .all()
    .flatMap((row) => {
      try { return JSON.parse(row.occasion_tags_json || "[]"); } catch { return []; }
    })
    .filter(Boolean))];
  const bundles = db.prepare("SELECT * FROM products WHERE publication_status = 'published' AND is_bundle = 1 ORDER BY created_at DESC LIMIT 8")
    .all().map(productFromRow);
  const trending = db.prepare(`
    SELECT p.*, SUM(oi.quantity) AS recent_units FROM products p
    JOIN order_items oi ON oi.product_id = p.id JOIN orders o ON o.id = oi.order_id
    WHERE p.publication_status = 'published' AND o.status IN ('processing','shipped','delivered')
      AND o.created_at >= datetime('now', '-30 days')
    GROUP BY p.id ORDER BY recent_units DESC LIMIT 8
  `).all().map(productFromRow);
  response.json({ categories, featured, bestSellers, newArrivals, offers, banners, occasions, bundles, trending });
});

app.get("/api/products/suggestions", async (request, response) => {
  const query = typeof request.query.q === "string" ? request.query.q.trim().slice(0, 100) : "";
  if (query.length < 2) return response.json({ suggestions: [] });
  const catalogue = db.prepare("SELECT * FROM products WHERE publication_status = 'published'").all().map(productFromRow);
  const ranked = rankCatalogue(catalogue, query, { limit: 8 });
  response.json({ suggestions: ranked.suggestions });
});

app.get("/api/products", async (request, response) => {
  const page = Math.max(1, Math.min(10000, Number(request.query.page) || 1));
  const limit = Math.min(48, Math.max(1, Number(request.query.limit) || 24));
  const filters = ["publication_status = 'published'"];
  const values = [];
  if (request.query.offers === "true") filters.push("compare_at_price_minor > price_minor");
  if (typeof request.query.category === "string" && request.query.category) {
    filters.push("category = ?");
    values.push(request.query.category.slice(0, 80));
  }
  if (typeof request.query.subcategory === "string" && request.query.subcategory) {
    filters.push("subcategory = ?");
    values.push(request.query.subcategory.slice(0, 80));
  }
  if (typeof request.query.brand === "string" && request.query.brand) {
    filters.push("brand = ?");
    values.push(request.query.brand.slice(0, 100));
  }
  if (typeof request.query.occasion === "string" && request.query.occasion.trim()) {
    filters.push("occasion_tags_json LIKE ?");
    values.push(`%${request.query.occasion.trim().slice(0, 40)}%`);
  }
  if (request.query.bundles === "true") filters.push("is_bundle = 1");
  const size = typeof request.query.size === "string" ? request.query.size.slice(0, 80) : "";
  const color = typeof request.query.color === "string" ? request.query.color.slice(0, 80) : "";
  const availableOnly = request.query.available === "true";
  if (size || color || availableOnly) {
    const variantFilters = ["v.product_id = products.id"];
    if (size) { variantFilters.push("v.size = ?"); values.push(size); }
    if (color) { variantFilters.push("v.color = ?"); values.push(color); }
    if (availableOnly) variantFilters.push("v.stock_quantity > 0");
    const matching = `EXISTS (SELECT 1 FROM product_variants v WHERE ${variantFilters.join(" AND ")})`;
    filters.push(!size && !color && availableOnly
      ? `(${matching} OR (stock_quantity > 0 AND NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = products.id)))`
      : matching);
  }
  const minPrice = Number(request.query.minPrice);
  const maxPrice = Number(request.query.maxPrice);
  if (Number.isFinite(minPrice) && minPrice >= 0) {
    filters.push("price_minor >= ?");
    values.push(Math.round(minPrice));
  }
  if (Number.isFinite(maxPrice) && maxPrice >= 0) {
    filters.push("price_minor <= ?");
    values.push(Math.round(maxPrice));
  }
  const minRating = Number(request.query.minRating);
  if (Number.isFinite(minRating) && minRating >= 1 && minRating <= 5) {
    filters.push("COALESCE((SELECT AVG(rating) FROM reviews WHERE product_id = products.id AND moderation_status = 'approved'), 0) >= ?");
    values.push(minRating);
  }
  const where = filters.join(" AND ");
  const total = db.prepare(`SELECT COUNT(*) AS count FROM products WHERE ${where}`).get(...values).count;
  const sortBy = {
    newest: "created_at DESC",
    price_asc: "price_minor ASC, created_at DESC",
    price_desc: "price_minor DESC, created_at DESC",
    rating: "(SELECT COALESCE(AVG(rating), 0) FROM reviews WHERE product_id = products.id AND moderation_status = 'approved') DESC, created_at DESC",
    popularity: "(SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.product_id = products.id AND o.status IN ('paid', 'processing', 'shipped', 'delivered')) DESC, created_at DESC",
  };
  const orderBy = sortBy[String(request.query.sort)] || sortBy.newest;
  let products = db.prepare(`SELECT * FROM products WHERE ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
    .all(...values, limit, (page - 1) * limit).map(productFromRow);
  const searchQuery = typeof request.query.q === "string" ? request.query.q.trim().slice(0, 100) : "";
  if (searchQuery) {
    const catalogue = db.prepare(`SELECT * FROM products WHERE ${where}`).all(...values).map(productFromRow);
    const ranked = rankCatalogue(catalogue, searchQuery, { limit: 200 });
    db.prepare("INSERT INTO search_events (id, query, result_count, created_at) VALUES (?, ?, ?, ?)")
      .run(newId(), searchQuery, ranked.products.length, now());
    const start = (page - 1) * limit;
    products = ranked.products.slice(start, start + limit);
    return response.json({
      products,
      page,
      pages: Math.max(1, Math.ceil(ranked.products.length / limit)),
      total: ranked.products.length,
    });
  }
  response.json({ products, page, pages: Math.ceil(total / limit), total });
});
app.get("/api/categories", async (_request, response) => {
  response.json({
    categories: db.prepare(`
      SELECT name AS category FROM categories
      UNION SELECT DISTINCT category FROM products WHERE publication_status = 'published'
      ORDER BY category COLLATE NOCASE
    `)
      .all().map((row) => row.category),
    subcategories: db.prepare(`
      SELECT DISTINCT name AS subcategory FROM subcategories
      UNION SELECT DISTINCT subcategory FROM products WHERE publication_status = 'published' AND subcategory != ''
      ORDER BY subcategory COLLATE NOCASE
    `)
      .all().map((row) => row.subcategory),
    sizes: db.prepare("SELECT DISTINCT size FROM product_variants WHERE size != '' ORDER BY size").all().map((row) => row.size),
    colors: db.prepare("SELECT DISTINCT color FROM product_variants WHERE color != '' ORDER BY color").all().map((row) => row.color),
    brands: db.prepare("SELECT DISTINCT brand FROM products WHERE publication_status = 'published' AND brand != '' ORDER BY brand")
      .all().map((row) => row.brand),
  });
});
app.get("/api/store-settings", async (_request, response) => {
  const website = getStoreSetting("website", defaultWebsiteSettings());
  response.json({
    shipping: getStoreSetting("shipping", { configured: false, flatMinor: 0, freeThresholdMinor: null }),
    tax: getStoreSetting("tax", { configured: false, rateBps: 0 }),
    payments: getStoreSetting("payments", { codEnabled: true }),
    policies: getStoreSetting("policies", defaultPolicySettings()),
    contact: website,
    fulfilmentLabels,
  });
});
app.post("/api/promotions/apply", async (request, response) => {
  const parsed = z.object({
    code: z.string().trim().min(1).max(40),
    subtotalMinor: z.number().int().nonnegative(),
  }).safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Enter a valid coupon code and subtotal." });
  const { coupon, discountMinor } = resolveCoupon(parsed.data.code, parsed.data.subtotalMinor);
  if (!coupon) return response.status(422).json({ message: "This coupon is invalid, expired, inactive, or does not meet its minimum spend." });
  response.json({ code: coupon.code, discountMinor });
});
app.get("/api/catalogue/items/:id", (request, response) => {
  const product = productFromRow(db.prepare("SELECT * FROM products WHERE id = ? AND publication_status = 'published'").get(request.params.id));
  if (!product) return response.status(404).json({ message: "This product is no longer available." });
  response.json({ product });
});
app.get("/api/products/:slug/also-bought", (request, response) => {
  const product = db.prepare("SELECT id FROM products WHERE slug = ? AND publication_status = 'published'").get(request.params.slug);
  if (!product) return response.status(404).json({ message: "Product not found." });
  const products = db.prepare(`
    SELECT p.*, COUNT(DISTINCT a.order_id) AS together FROM order_items a
    JOIN order_items b ON b.order_id = a.order_id AND b.product_id != a.product_id
    JOIN products p ON p.id = b.product_id JOIN orders o ON o.id = a.order_id
    WHERE a.product_id = ? AND p.publication_status = 'published' AND o.status = 'delivered'
    GROUP BY p.id ORDER BY together DESC LIMIT 4
  `).all(product.id).map(productFromRow);
  response.json({ products });
});
app.get("/api/products/:slug", async (request, response) => {
  const product = productFromRow(db.prepare("SELECT * FROM products WHERE slug = ? AND publication_status = 'published'").get(request.params.slug));
  if (!product) return response.status(404).json({ message: "Product not found." });
  response.json({ product });
});
app.get("/api/products/:slug/related", async (request, response) => {
  const product = db.prepare("SELECT id, category, subcategory FROM products WHERE slug = ? AND publication_status = 'published'")
    .get(request.params.slug);
  if (!product) return response.status(404).json({ message: "Product not found." });
  const products = db.prepare(`
    SELECT * FROM products
    WHERE publication_status = 'published' AND id != ? AND category = ?
    ORDER BY CASE WHEN ? != '' AND subcategory = ? THEN 0 ELSE 1 END, created_at DESC
    LIMIT 4
  `).all(product.id, product.category, product.subcategory, product.subcategory).map(productFromRow);
  response.json({ products });
});
app.get("/api/products/:slug/reviews", async (request, response) => {
  const product = db.prepare("SELECT id FROM products WHERE slug = ? AND publication_status = 'published'").get(request.params.slug);
  if (!product) return response.status(404).json({ message: "Product not found." });
  const reviews = db.prepare(`
    SELECT r.*, u.name AS reviewer_name FROM reviews r
    JOIN users u ON u.id = r.user_id WHERE r.product_id = ? AND r.moderation_status = 'approved' ORDER BY r.created_at DESC
  `).all(product.id).map((row) => ({
    _id: row.id,
    id: row.id,
    user: { name: row.reviewer_name },
    product: row.product_id,
    order: row.order_id,
    rating: row.rating,
    title: row.title,
    body: row.body,
    verifiedPurchase: Boolean(row.verified_purchase),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
  response.json({ reviews });
});
app.post("/api/products/:slug/reviews", requireAuth, async (request, response) => {
  const product = productFromRow(db.prepare("SELECT * FROM products WHERE slug = ? AND publication_status = 'published'").get(request.params.slug));
  if (!product) return response.status(404).json({ message: "Product not found." });
  const parsed = z.object({
    orderId: z.string().regex(/^[a-f\d]{24}$/i),
    rating: z.number().int().min(1).max(5),
    title: z.string().trim().max(120).optional().default(""),
    body: z.string().trim().min(5).max(3000),
  }).safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Provide a rating and review." });
  const purchased = db.prepare(`
    SELECT 1 FROM orders o JOIN order_items i ON i.order_id = o.id
    WHERE o.id = ? AND o.user_id = ? AND o.status IN ('paid', 'processing', 'shipped', 'delivered')
      AND (o.payment_method != 'cod' OR o.payment_status = 'paid')
      AND i.product_id = ?
  `).get(parsed.data.orderId, request.user.id, product.id);
  if (!purchased) return response.status(403).json({ message: "A completed purchase is required to review this item." });
  if (db.prepare("SELECT 1 FROM reviews WHERE user_id = ? AND product_id = ? AND order_id = ?")
    .get(request.user.id, product.id, parsed.data.orderId)) {
    return response.status(409).json({ message: "You have already reviewed this product for that order." });
  }
  const id = newId();
  const timestamp = now();
  db.prepare(`
    INSERT INTO reviews (id, user_id, product_id, order_id, rating, title, body, moderation_status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
  `).run(id, request.user.id, product.id, parsed.data.orderId, parsed.data.rating, parsed.data.title, parsed.data.body, timestamp, timestamp);
  const row = db.prepare("SELECT * FROM reviews WHERE id = ?").get(id);
  const review = {
    _id: row.id,
    id: row.id,
    user: request.user.id,
    product: row.product_id,
    order: row.order_id,
    rating: row.rating,
    title: row.title,
    body: row.body,
    verifiedPurchase: Boolean(row.verified_purchase),
    moderationStatus: row.moderation_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  response.status(201).json({ review });
});

app.get("/api/cart", optionalAuth, async (request, response) => {
  const guestHash = request.user ? null : touchGuestCart(request, response, existingGuestCartHash(request));
  const cart = request.user ? cartFromRows(request.user.id) : guestHash ? guestCartFromRows(guestHash) : { user: null, items: [] };
  response.json({ cart });
});
app.post("/api/cart/items", optionalAuth, async (request, response) => {
  const parsed = z.object({
    productId: z.string().regex(/^[a-f\d]{24}$/i),
    variantId: z.string().regex(/^[a-f\d]{24}$/i).or(z.literal("")).optional().default(""),
    quantity: z.number().int().min(1).max(99),
    customization: z.string().trim().max(500).optional().default(""),
  }).safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Product and valid quantity are required." });
  const product = productFromRow(db.prepare("SELECT * FROM products WHERE id = ? AND publication_status = 'published'").get(parsed.data.productId));
  if (!product) return response.status(404).json({ message: "Product not found." });
  const variants = product.variants || [];
  if (variants.length && !parsed.data.variantId) {
    return response.status(400).json({ message: "Choose a size, flavour, or weight before adding this treat." });
  }
  const variant = parsed.data.variantId ? variants.find((item) => item.id === parsed.data.variantId) : null;
  if (parsed.data.variantId && !variant) return response.status(404).json({ message: "That option is not available." });
  const available = variant ? variant.stockQuantity : product.stockQuantity;
  if (available < parsed.data.quantity) return response.status(409).json({ message: "Not enough stock is available." });
  const timestamp = now();
  const variantId = parsed.data.variantId || "";
  if (!request.user) {
    const tokenHash = getOrCreateGuestCartHash(request, response);
    db.prepare(`
      INSERT INTO guest_cart_items (token_hash, product_id, variant_id, quantity, customization) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(token_hash, product_id, variant_id) DO UPDATE SET quantity = excluded.quantity, customization = excluded.customization
    `).run(tokenHash, product.id, variantId, parsed.data.quantity, parsed.data.customization);
    db.prepare("UPDATE guest_cart_sessions SET updated_at = ?, expires_at = ? WHERE token_hash = ?")
      .run(timestamp, new Date(Date.now() + guestCartMaxAgeMs).toISOString(), tokenHash);
    return response.json({ cart: guestCartFromRows(tokenHash) });
  }
  db.transaction(() => {
    db.prepare("INSERT INTO carts (user_id, updated_at) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET updated_at = excluded.updated_at")
      .run(request.user.id, timestamp);
    db.prepare(`
      INSERT INTO cart_items (user_id, product_id, variant_id, quantity, customization) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id, product_id, variant_id) DO UPDATE SET quantity = excluded.quantity, customization = excluded.customization
    `).run(request.user.id, product.id, variantId, parsed.data.quantity, parsed.data.customization);
  })();
  response.json({ cart: cartFromRows(request.user.id) });
});
app.delete("/api/cart/items/:productId", optionalAuth, async (request, response) => {
  if (!/^[a-f\d]{24}$/i.test(request.params.productId)) return response.status(400).json({ message: "Invalid product ID." });
  const variantId = typeof request.query.variantId === "string" ? request.query.variantId : "";
  if (!request.user) {
    const tokenHash = touchGuestCart(request, response, existingGuestCartHash(request));
    if (!tokenHash) return response.json({ cart: { user: null, items: [] } });
    db.prepare("DELETE FROM guest_cart_items WHERE token_hash = ? AND product_id = ? AND variant_id = ?")
      .run(tokenHash, request.params.productId, variantId);
    return response.json({ cart: guestCartFromRows(tokenHash) });
  }
  db.prepare("DELETE FROM cart_items WHERE user_id = ? AND product_id = ? AND variant_id = ?")
    .run(request.user.id, request.params.productId, variantId);
  response.json({ cart: cartFromRows(request.user.id) });
});

app.get("/api/wishlist", requireAuth, async (request, response) => {
  const products = db.prepare(`
    SELECT p.* FROM wishlists w JOIN products p ON p.id = w.product_id
    WHERE w.user_id = ? ORDER BY w.created_at DESC
  `).all(request.user.id).map(productFromRow);
  response.json({ products });
});
app.post("/api/wishlist/:productId", requireAuth, async (request, response) => {
  if (!/^[a-f\d]{24}$/i.test(request.params.productId)) return response.status(400).json({ message: "Invalid product ID." });
  if (!db.prepare("SELECT 1 FROM products WHERE id = ?").get(request.params.productId)) return response.status(404).json({ message: "Product not found." });
  db.prepare("INSERT INTO wishlists (user_id, product_id, created_at) VALUES (?, ?, ?) ON CONFLICT(user_id, product_id) DO NOTHING")
    .run(request.user.id, request.params.productId, now());
  response.json({ saved: true });
});
app.delete("/api/wishlist/:productId", requireAuth, async (request, response) => {
  db.prepare("DELETE FROM wishlists WHERE user_id = ? AND product_id = ?").run(request.user.id, request.params.productId);
  response.json({ saved: false });
});

app.post("/api/checkout/quote", optionalAuth, async (request, response) => {
  const parsed = z.object({
    couponCode: z.string().trim().max(40).optional().default(""),
    postalCode: z.string().trim().max(12).optional().default(""),
  }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Coupon code is invalid." });
  const referralProblem = referralError(db, parsed.data.couponCode, request.user?.id);
  if (referralProblem) return response.status(422).json({ message: referralProblem });
  const guestHash = request.user ? null : touchGuestCart(request, response, existingGuestCartHash(request));
  const cart = request.user ? cartFromRows(request.user.id) : guestHash ? guestCartFromRows(guestHash) : { items: [] };
  if (!cart.items.length) return response.status(400).json({ message: "Your cart is empty." });
  const quote = calculateCheckoutQuote(cart.items, parsed.data.couponCode, { postalCode: parsed.data.postalCode });
  if (parsed.data.couponCode && !quote.couponCode) {
    return response.status(422).json({ message: "This coupon is invalid, expired, inactive, or does not meet its minimum spend." });
  }
  response.json({ quote });
});

app.post("/api/orders", optionalAuth, async (request, response) => {
  const addressSchema = z.object({
    fullName: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(8).max(20),
    addressLine1: z.string().trim().min(4).max(200),
    addressLine2: z.string().trim().max(200).optional().default(""),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    postalCode: z.string().trim().min(4).max(12),
    country: z.string().trim().default("India"),
  });
  const parsed = z.object({
    shippingAddress: addressSchema,
    couponCode: z.string().trim().max(40).optional().default(""),
    paymentMethod: z.literal("cod").default("cod"),
    guestEmail: z.string().email().max(254).optional(),
    guestName: z.string().trim().max(120).optional(),
    deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    deliverySlotId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
  }).safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Complete shipping address is required." });
  if (!request.user && !parsed.data.guestEmail) {
    return response.status(400).json({ message: "Enter an email address to checkout as a guest, or sign in." });
  }
  const referralProblem = referralError(db, parsed.data.couponCode, request.user?.id);
  if (referralProblem) return response.status(422).json({ message: referralProblem });
  const paymentSettings = getStoreSetting("payments", { codEnabled: true });
  if (parsed.data.paymentMethod === "cod" && !paymentSettings.codEnabled) {
    return response.status(409).json({ message: "Cash on delivery is currently unavailable for this store." });
  }

  const guestHash = request.user ? null : touchGuestCart(request, response, existingGuestCartHash(request));
  const cart = request.user ? cartFromRows(request.user.id) : guestHash ? guestCartFromRows(guestHash) : { items: [] };
  if (!cart.items.length) return response.status(400).json({ message: "Your cart is empty." });
  const quote = calculateCheckoutQuote(cart.items, parsed.data.couponCode, { postalCode: parsed.data.shippingAddress.postalCode });
  if (quote.unserviceable) return response.status(409).json({ message: "This PIN code is outside the bakery’s delivery area." });
  if (!quote.configured) return response.status(409).json({ message: "Shipping and tax rules must be configured by the store before checkout can be completed." });
  if (parsed.data.couponCode && !quote.couponCode) {
    return response.status(422).json({ message: "This coupon is invalid, expired, inactive, or does not meet its minimum spend." });
  }
  const activeZoneCount = db.prepare("SELECT COUNT(*) AS count FROM delivery_zones WHERE active = 1").get().count;
  if (activeZoneCount > 0 && (!parsed.data.deliveryDate || !parsed.data.deliverySlotId)) {
    return response.status(400).json({ message: "Choose a delivery date and time slot for your PIN code." });
  }
  if (parsed.data.deliverySlotId && parsed.data.deliveryDate) {
    const slot = db.prepare("SELECT * FROM delivery_slots WHERE id = ? AND active = 1").get(parsed.data.deliverySlotId);
    if (!slot) return response.status(409).json({ message: "That delivery slot is not available." });
    if (slotCapacityUsed(db, slot.id, parsed.data.deliveryDate) >= slot.capacity) {
      return response.status(409).json({ message: "That delivery slot is full. Choose another time." });
    }
  }
  const customer = request.user || await findOrCreateGuestUser({
    email: parsed.data.guestEmail,
    name: parsed.data.guestName || parsed.data.shippingAddress.fullName,
    phone: parsed.data.shippingAddress.phone,
  });
  const orderId = newId();
  const timestamp = now();
  const orderNumber = `FB-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const lookupToken = crypto.randomBytes(32).toString("hex");
  const lookupTokenHash = crypto.createHash("sha256").update(lookupToken).digest("hex");
  const reserveStockAndCreateOrder = db.transaction(() => {
    let subtotalMinor = 0;
    const orderItems = [];
    for (const item of cart.items) {
      const current = db.prepare("SELECT * FROM products WHERE id = ? AND publication_status = 'published'").get(item.product.id);
      if (!current) throw Object.assign(new Error("A cart product is no longer available."), { status: 409 });
      const variantId = item.variantId || "";
      const variant = variantId
        ? db.prepare("SELECT * FROM product_variants WHERE id = ? AND product_id = ?").get(variantId, item.product.id)
        : null;
      if (variantId && !variant) throw Object.assign(new Error("A selected option is no longer available."), { status: 409 });
      const reservation = variant
        ? db.prepare(`
            UPDATE product_variants SET stock_quantity = stock_quantity - ?, updated_at = ?
            WHERE id = ? AND stock_quantity >= ?
          `).run(item.quantity, timestamp, variant.id, item.quantity)
        : db.prepare(`
            UPDATE products SET stock_quantity = stock_quantity - ?, updated_at = ?
            WHERE id = ? AND publication_status = 'published' AND stock_quantity >= ?
          `).run(item.quantity, timestamp, item.product.id, item.quantity);
      if (!reservation.changes) throw Object.assign(new Error(`${current.name} does not have enough stock.`), { status: 409 });
      const unitPrice = variant ? variant.price_minor : current.price_minor;
      subtotalMinor += unitPrice * item.quantity;
      const priced = productFromRow(current);
      orderItems.push({
        product: { ...priced, priceMinor: unitPrice },
        quantity: item.quantity,
        variantId,
        variantLabel: variant ? variant.label : "",
        customization: item.customization || "",
      });
    }
    const currentQuote = calculateCheckoutQuote(orderItems, parsed.data.couponCode, { postalCode: parsed.data.shippingAddress.postalCode });
    if (subtotalMinor !== currentQuote.subtotalMinor) {
      throw new Error("Order subtotal did not match the current product prices.");
    }
    if (!currentQuote.configured) throw Object.assign(new Error("Shipping and tax rules must be configured before checkout."), { status: 409 });
    if (parsed.data.couponCode && !currentQuote.couponCode) {
      throw Object.assign(new Error("This coupon is invalid, expired, inactive, or does not meet its minimum spend."), { status: 422 });
    }
    const orderStatus = parsed.data.paymentMethod === "cod" ? "processing" : "pending_payment";
    const reservationExpiresAt = parsed.data.paymentMethod === "cod"
      ? null
      : new Date(Date.now() + 15 * 60_000).toISOString();
    const slotLabel = parsed.data.deliverySlotId
      ? db.prepare("SELECT start_time, end_time FROM delivery_slots WHERE id = ?").get(parsed.data.deliverySlotId)
      : null;
    db.prepare(`
      INSERT INTO orders
        (id, user_id, order_number, subtotal_minor, shipping_minor, tax_minor, discount_minor, coupon_code, total_minor,
         shipping_address_json, status, payment_method, payment_status, reservation_expires_at, created_at, updated_at,
         guest_email, guest_phone, lookup_token_hash, delivery_date, delivery_slot_id, delivery_slot_label)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(orderId, customer.id, orderNumber, subtotalMinor, currentQuote.shippingMinor, currentQuote.taxMinor,
      currentQuote.discountMinor, currentQuote.couponCode, currentQuote.totalMinor,
      JSON.stringify(parsed.data.shippingAddress), orderStatus, parsed.data.paymentMethod,
      reservationExpiresAt, timestamp, timestamp,
      request.user ? "" : parsed.data.guestEmail.toLowerCase(),
      request.user ? "" : parsed.data.shippingAddress.phone,
      request.user ? "" : lookupTokenHash,
      parsed.data.deliveryDate || null,
      parsed.data.deliverySlotId || null,
      slotLabel ? `${slotLabel.start_time}–${slotLabel.end_time}` : "");
    for (const item of orderItems) {
      db.prepare(`
        INSERT INTO order_items (id, order_id, product_id, name, image, quantity, unit_price_minor, variant_id, variant_label, customization)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(newId(), orderId, item.product.id, item.product.name, item.product.images[0]?.url || "",
        item.quantity, item.product.priceMinor, item.variantId, item.variantLabel, item.customization);
    }
    if (currentQuote.couponCode) {
      const redeemed = db.prepare(`
        UPDATE coupons SET redemption_count = redemption_count + 1
        WHERE code = ? COLLATE NOCASE AND active = 1
          AND (max_redemptions IS NULL OR redemption_count < max_redemptions)
      `).run(currentQuote.couponCode);
      if (!redeemed.changes) throw Object.assign(new Error("This coupon has reached its redemption limit."), { status: 409 });
    }
    if (request.user) db.prepare("DELETE FROM cart_items WHERE user_id = ?").run(request.user.id);
    else if (guestHash) db.prepare("DELETE FROM guest_cart_items WHERE token_hash = ?").run(guestHash);
  });
  reserveStockAndCreateOrder.immediate();
  const createdOrder = orderFromRow(db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId));
  if (!request.user) setOrderLookupCookie(response, lookupToken);
  const notification = await notifyOrderEvent(db, {
    ...createdOrder,
    user: { email: request.user?.email || parsed.data.guestEmail },
    guestEmail: parsed.data.guestEmail || "",
  }, createdOrder.status);
  if (createdOrder.paymentMethod === "cod") {
    return response.status(201).json({
      order: createdOrder,
      emailSent: notification.emailSent,
      lookupToken: request.user ? undefined : lookupToken,
    });
  }
  response.status(201).json({ order: createdOrder, lookupToken: request.user ? undefined : lookupToken });
});

registerBakeryRoutes(app, {
  db,
  now,
  newId,
  productFromRow,
  orderFromRow,
  requireAuth,
  optionalAuth,
  requireAdmin,
  getRazorpay,
  setOrderLookupCookie,
});

app.get("/api/orders/my-orders", requireAuth, async (request, response) => {
  const orders = db.prepare("SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC")
    .all(request.user.id).map((row) => ({
      ...orderFromRow(row),
      requests: db.prepare("SELECT id, type, reason, status, created_at AS createdAt FROM customer_requests WHERE order_id = ? ORDER BY created_at DESC")
        .all(row.id),
    }));
  response.json({ orders });
});
app.get("/api/orders/:id", optionalAuth, async (request, response) => {
  if (!/^[a-f\d]{24}$/i.test(request.params.id)) return response.status(400).json({ message: "Invalid order ID." });
  const row = db.prepare("SELECT * FROM orders WHERE id = ?").get(request.params.id);
  if (!orderAccessible(request, row)) return response.status(404).json({ message: "Order not found." });
  const order = orderFromRow(row);
  order.requests = db.prepare("SELECT id, type, reason, status, created_at AS createdAt FROM customer_requests WHERE order_id = ? ORDER BY created_at DESC")
    .all(order.id);
  order.statusLabel = fulfilmentLabels[order.status] || order.status;
  order.requests.push(...db.prepare("SELECT id, 'exchange' AS type, reason, status, created_at AS createdAt FROM exchange_requests WHERE order_id = ?")
    .all(order.id));
  response.json({ order });
});
app.post("/api/orders/:id/cancellation", requireAuth, async (request, response) => {
  if (!/^[a-f\d]{24}$/i.test(request.params.id)) return response.status(400).json({ message: "Invalid order ID." });
  const parsed = z.object({ reason: z.string().trim().max(1000).optional().default("") }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Cancellation details are invalid." });
  const order = db.prepare("SELECT * FROM orders WHERE id = ? AND user_id = ?").get(request.params.id, request.user.id);
  if (!order) return response.status(404).json({ message: "Order not found." });
  if (!["pending_payment", "paid", "processing"].includes(order.status)) {
    return response.status(409).json({ message: "This order is no longer eligible for cancellation." });
  }
  if (order.status === "pending_payment" && !order.payment_order_id) {
    const cancelAndRelease = db.transaction(() => {
      const changed = db.prepare("UPDATE orders SET status = 'cancelled', updated_at = ? WHERE id = ? AND user_id = ? AND status = 'pending_payment'")
        .run(now(), order.id, request.user.id);
      if (!changed.changes) return false;
      const items = db.prepare("SELECT product_id, variant_id, quantity FROM order_items WHERE order_id = ?").all(order.id);
      for (const item of items) restoreLineStock(item);
      if (order.coupon_code) {
        db.prepare("UPDATE coupons SET redemption_count = MAX(0, redemption_count - 1) WHERE code = ? COLLATE NOCASE")
          .run(order.coupon_code);
      }
      return true;
    });
    if (!cancelAndRelease.immediate()) return response.status(409).json({ message: "The order status changed; refresh and try again." });
    return response.json({ order: orderFromRow(db.prepare("SELECT * FROM orders WHERE id = ?").get(order.id)), request: null });
  }
  const existing = db.prepare(`
    SELECT id FROM customer_requests WHERE order_id = ? AND user_id = ? AND type = 'cancellation'
      AND status IN ('submitted', 'under_review', 'approved')
  `).get(order.id, request.user.id);
  if (existing) return response.status(409).json({ message: "A cancellation request is already open for this order." });
  const timestamp = now();
  const requestId = newId();
  db.prepare(`
    INSERT INTO customer_requests (id, order_id, user_id, type, reason, created_at, updated_at)
    VALUES (?, ?, ?, 'cancellation', ?, ?, ?)
  `).run(requestId, order.id, request.user.id, parsed.data.reason, timestamp, timestamp);
  response.status(201).json({ request: { id: requestId, type: "cancellation", reason: parsed.data.reason, status: "submitted", createdAt: timestamp } });
});
app.post("/api/orders/:id/returns", requireAuth, async (request, response) => {
  if (!/^[a-f\d]{24}$/i.test(request.params.id)) return response.status(400).json({ message: "Invalid order ID." });
  const parsed = z.object({
    reason: z.string().trim().min(5).max(1000),
    type: z.enum(["return", "refund"]).default("return"),
  }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Provide a reason for your return or refund request." });
  const order = db.prepare("SELECT * FROM orders WHERE id = ? AND user_id = ?").get(request.params.id, request.user.id);
  if (!order) return response.status(404).json({ message: "Order not found." });
  if (order.status !== "delivered") return response.status(409).json({ message: "Return and refund requests are available after delivery." });
  const existing = db.prepare(`
    SELECT id FROM customer_requests WHERE order_id = ? AND user_id = ? AND type IN ('return', 'refund')
      AND status IN ('submitted', 'under_review', 'approved')
  `).get(order.id, request.user.id);
  if (existing) return response.status(409).json({ message: "A return or refund request is already open for this order." });
  const timestamp = now();
  const requestId = newId();
  db.prepare(`
    INSERT INTO customer_requests (id, order_id, user_id, type, reason, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(requestId, order.id, request.user.id, parsed.data.type, parsed.data.reason, timestamp, timestamp);
  response.status(201).json({ request: { id: requestId, type: parsed.data.type, reason: parsed.data.reason, status: "submitted", createdAt: timestamp } });
});

app.post("/api/payments/razorpay/order", optionalAuth, async (request, response, next) => {
  try {
    if (!/^[a-f\d]{24}$/i.test(request.body?.orderId || "")) return response.status(400).json({ message: "Valid order ID is required." });
    const candidate = db.prepare(`
      SELECT * FROM orders WHERE id = ? AND status = 'pending_payment' AND reservation_expires_at > ?
    `).get(request.body.orderId, now());
    if (!orderAccessible(request, candidate)) return response.status(404).json({ message: "Pending order not found." });
    const order = orderFromRow(candidate);
    const paymentOrder = await getRazorpay().orders.create({
      amount: order.totalMinor,
      currency: order.currency,
      receipt: order.orderNumber,
    });
    db.prepare("UPDATE orders SET payment_order_id = ?, updated_at = ? WHERE id = ?")
      .run(paymentOrder.id, now(), order.id);
    response.json({ keyId: process.env.RAZORPAY_KEY_ID, razorpayOrderId: paymentOrder.id, amount: paymentOrder.amount, currency: paymentOrder.currency });
  } catch (error) {
    next(error);
  }
});
app.post("/api/payments/razorpay/verify", optionalAuth, async (request, response, next) => {
  try {
    const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = request.body || {};
    if (![orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature].every((value) => typeof value === "string")) {
      return response.status(400).json({ message: "Payment verification fields are required." });
    }
    if (!/^[a-f\d]{24}$/i.test(orderId) || !verifyRazorpaySignature(razorpayOrderId, razorpayPaymentId, razorpaySignature)) {
      return response.status(400).json({ message: "Payment signature is invalid." });
    }
    const candidate = db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId);
    if (!orderAccessible(request, candidate)) return response.status(404).json({ message: "Order not found." });
    const timestamp = now();
    const updated = db.prepare(`
      UPDATE orders SET status = 'paid', payment_status = 'paid', payment_id = ?, updated_at = ?
      WHERE id = ? AND payment_order_id = ? AND status = 'pending_payment'
        AND reservation_expires_at > ?
    `).run(razorpayPaymentId, timestamp, orderId, razorpayOrderId, timestamp);
    const order = updated.changes
      ? orderFromRow(db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId))
      : null;
    if (!order) return response.status(409).json({ message: "Order is already paid or payment does not match." });
    const emailSent = (await notifyOrderEvent(db, {
      ...order,
      user: request.user || { email: order.guestEmail },
    }, "paid")).emailSent;
    response.json({ order, emailSent });
  } catch (error) {
    next(error);
  }
});

app.use("/api/admin", requireAuth, requireAdmin);
registerCommerceExtras(app, { db, now, newId, requireAuth, orderFromRow });
registerRewards(app, { db, now, newId, requireAuth });
app.get("/api/admin/dashboard", async (_request, response) => {
  const lowStockThreshold = getStoreSetting("inventory", { lowStockThreshold: 5 }).lowStockThreshold;
  const totals = db.prepare(`
    SELECT
      (SELECT COALESCE(SUM(total_minor), 0) FROM orders
        WHERE payment_status = 'paid' AND status NOT IN ('cancelled', 'refunded')) AS sales_minor,
      (SELECT COUNT(*) FROM orders) AS order_count,
      (SELECT COUNT(*) FROM users WHERE role = 'customer') AS customer_count,
      (SELECT COUNT(*) FROM products WHERE publication_status != 'archived') AS product_count,
      (SELECT COUNT(*) FROM orders WHERE status IN ('pending_payment', 'paid', 'processing')) AS pending_order_count,
      (SELECT COUNT(*) FROM orders
        WHERE admin_acknowledged_at IS NULL
          AND status IN ('paid', 'processing', 'shipped', 'delivered')
          AND payment_status != 'refunded'
          AND (payment_method = 'cod' OR payment_status = 'paid')) AS awaiting_acknowledgement_count
  `).get();
  const firstDay = new Date(Date.now() - 13 * 24 * 60 * 60_000).toISOString().slice(0, 10);
  const dailyRows = db.prepare(`
    SELECT date(created_at) AS day, COALESCE(SUM(total_minor), 0) AS revenue_minor
    FROM orders
    WHERE payment_status = 'paid' AND status NOT IN ('cancelled', 'refunded') AND created_at >= ?
    GROUP BY date(created_at)
  `).all(firstDay);
  const dailyRevenue = new Map(dailyRows.map((row) => [row.day, row.revenue_minor]));
  const sales = Array.from({ length: 14 }, (_, index) => {
    const day = new Date(Date.now() - (13 - index) * 24 * 60 * 60_000).toISOString().slice(0, 10);
    return { day, revenueMinor: dailyRevenue.get(day) || 0 };
  });
  const lowStockProducts = db.prepare(`
    SELECT * FROM products
    WHERE publication_status != 'archived' AND stock_quantity <= ?
    ORDER BY stock_quantity ASC, name COLLATE NOCASE
  `).all(lowStockThreshold).map(productFromRow);
  const recentOrders = db.prepare("SELECT * FROM orders ORDER BY created_at DESC LIMIT 8").all()
    .map((row) => orderFromRow(row, { withUser: true }));
  response.json({
    totals: {
      salesMinor: totals.sales_minor,
      orders: totals.order_count,
      customers: totals.customer_count,
      products: totals.product_count,
      pendingOrders: totals.pending_order_count,
      awaitingAcknowledgementOrders: totals.awaiting_acknowledgement_count,
    },
    lowStockThreshold,
    lowStockProducts,
    sales,
    recentOrders,
  });
});
app.get("/api/admin/categories", async (_request, response) => {
  const categories = db.prepare("SELECT * FROM categories ORDER BY name COLLATE NOCASE").all().map((category) => ({
    id: category.id,
    name: category.name,
    productCount: db.prepare("SELECT COUNT(*) AS count FROM products WHERE category = ? COLLATE NOCASE AND publication_status != 'archived'")
      .get(category.name).count,
    subcategories: db.prepare(`
      SELECT s.id, s.name,
        (SELECT COUNT(*) FROM products p WHERE p.category = c.name COLLATE NOCASE
          AND p.subcategory = s.name COLLATE NOCASE AND p.publication_status != 'archived') AS productCount
      FROM subcategories s JOIN categories c ON c.id = s.category_id
      WHERE c.id = ? ORDER BY s.name COLLATE NOCASE
    `).all(category.id),
  }));
  response.json({ categories });
});
app.post("/api/admin/categories", async (request, response) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(80) }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Enter a category name between 2 and 80 characters." });
  if (db.prepare("SELECT 1 FROM categories WHERE name = ? COLLATE NOCASE").get(parsed.data.name)) {
    return response.status(409).json({ message: "That category already exists." });
  }
  const id = newId();
  const timestamp = now();
  db.prepare("INSERT INTO categories (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)")
    .run(id, parsed.data.name, timestamp, timestamp);
  response.status(201).json({ category: { id, name: parsed.data.name, productCount: 0, subcategories: [] } });
});
app.patch("/api/admin/categories/:id", async (request, response) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(80) }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Enter a valid category name." });
  const current = db.prepare("SELECT * FROM categories WHERE id = ?").get(request.params.id);
  if (!current) return response.status(404).json({ message: "Category not found." });
  if (db.prepare("SELECT 1 FROM categories WHERE name = ? COLLATE NOCASE AND id != ?").get(parsed.data.name, current.id)) {
    return response.status(409).json({ message: "That category already exists." });
  }
  const timestamp = now();
  db.transaction(() => {
    db.prepare("UPDATE categories SET name = ?, updated_at = ? WHERE id = ?").run(parsed.data.name, timestamp, current.id);
    db.prepare("UPDATE products SET category = ?, updated_at = ? WHERE category = ? COLLATE NOCASE")
      .run(parsed.data.name, timestamp, current.name);
  })();
  response.json({ category: { id: current.id, name: parsed.data.name } });
});
app.delete("/api/admin/categories/:id", async (request, response) => {
  const category = db.prepare("SELECT * FROM categories WHERE id = ?").get(request.params.id);
  if (!category) return response.status(404).json({ message: "Category not found." });
  const usage = db.prepare("SELECT COUNT(*) AS count FROM products WHERE category = ? COLLATE NOCASE AND publication_status != 'archived'")
    .get(category.name).count;
  if (usage) return response.status(409).json({ message: "Reassign or archive products in this category before deleting it." });
  db.prepare("DELETE FROM categories WHERE id = ?").run(category.id);
  response.json({ success: true });
});
app.post("/api/admin/categories/:id/subcategories", async (request, response) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(80) }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Enter a subcategory name between 2 and 80 characters." });
  const category = db.prepare("SELECT id FROM categories WHERE id = ?").get(request.params.id);
  if (!category) return response.status(404).json({ message: "Category not found." });
  if (db.prepare("SELECT 1 FROM subcategories WHERE category_id = ? AND name = ? COLLATE NOCASE").get(category.id, parsed.data.name)) {
    return response.status(409).json({ message: "That subcategory already exists in this category." });
  }
  const id = newId();
  const timestamp = now();
  db.prepare("INSERT INTO subcategories (id, category_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, category.id, parsed.data.name, timestamp, timestamp);
  response.status(201).json({ subcategory: { id, name: parsed.data.name, productCount: 0 } });
});
app.patch("/api/admin/subcategories/:id", async (request, response) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(80) }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Enter a valid subcategory name." });
  const current = db.prepare(`
    SELECT s.*, c.name AS category_name FROM subcategories s
    JOIN categories c ON c.id = s.category_id WHERE s.id = ?
  `).get(request.params.id);
  if (!current) return response.status(404).json({ message: "Subcategory not found." });
  if (db.prepare("SELECT 1 FROM subcategories WHERE category_id = ? AND name = ? COLLATE NOCASE AND id != ?")
    .get(current.category_id, parsed.data.name, current.id)) {
    return response.status(409).json({ message: "That subcategory already exists in this category." });
  }
  const timestamp = now();
  db.transaction(() => {
    db.prepare("UPDATE subcategories SET name = ?, updated_at = ? WHERE id = ?").run(parsed.data.name, timestamp, current.id);
    db.prepare("UPDATE products SET subcategory = ?, updated_at = ? WHERE category = ? COLLATE NOCASE AND subcategory = ? COLLATE NOCASE")
      .run(parsed.data.name, timestamp, current.category_name, current.name);
  })();
  response.json({ subcategory: { id: current.id, name: parsed.data.name } });
});
app.delete("/api/admin/subcategories/:id", async (request, response) => {
  const subcategory = db.prepare(`
    SELECT s.*, c.name AS category_name FROM subcategories s
    JOIN categories c ON c.id = s.category_id WHERE s.id = ?
  `).get(request.params.id);
  if (!subcategory) return response.status(404).json({ message: "Subcategory not found." });
  const usage = db.prepare("SELECT COUNT(*) AS count FROM products WHERE category = ? COLLATE NOCASE AND subcategory = ? COLLATE NOCASE AND publication_status != 'archived'")
    .get(subcategory.category_name, subcategory.name).count;
  if (usage) return response.status(409).json({ message: "Reassign or archive products in this subcategory before deleting it." });
  db.prepare("DELETE FROM subcategories WHERE id = ?").run(subcategory.id);
  response.json({ success: true });
});
app.get("/api/admin/customers", async (_request, response) => {
  const customers = db.prepare(`
    SELECT u.id, u.name, u.email, u.phone, u.is_active, u.email_verified, u.created_at,
      COUNT(DISTINCT o.id) AS order_count,
      COALESCE(SUM(CASE WHEN o.payment_status = 'paid' AND o.status NOT IN ('cancelled', 'refunded') THEN o.total_minor ELSE 0 END), 0) AS spend_minor
    FROM users u LEFT JOIN orders o ON o.user_id = u.id
    WHERE u.role = 'customer'
    GROUP BY u.id ORDER BY u.created_at DESC LIMIT 500
  `).all().map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    active: Boolean(row.is_active),
    emailVerified: Boolean(row.email_verified),
    orderCount: row.order_count,
    spendMinor: row.spend_minor,
    createdAt: row.created_at,
  }));
  response.json({ customers });
});
app.get("/api/admin/customers/:id", async (request, response) => {
  if (!/^[a-f\d]{24}$/i.test(request.params.id)) return response.status(400).json({ message: "Invalid customer ID." });
  const row = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'customer'").get(request.params.id);
  if (!row) return response.status(404).json({ message: "Customer not found." });
  const user = userFromRow(row, { includeAddresses: true });
  const orders = db.prepare("SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 50")
    .all(row.id).map((order) => orderFromRow(order));
  response.json({ customer: { ...user, active: Boolean(row.is_active), orders } });
});
app.patch("/api/admin/customers/:id", async (request, response) => {
  const parsed = z.object({ active: z.boolean() }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Choose whether this customer account should be active." });
  if (!/^[a-f\d]{24}$/i.test(request.params.id)) return response.status(400).json({ message: "Invalid customer ID." });
  const updated = db.prepare(`
    UPDATE users SET is_active = ?, auth_version = auth_version + 1, updated_at = ?
    WHERE id = ? AND role = 'customer'
  `).run(Number(parsed.data.active), now(), request.params.id);
  if (!updated.changes) return response.status(404).json({ message: "Customer not found." });
  const row = db.prepare("SELECT id, name, email, phone, is_active, email_verified, created_at FROM users WHERE id = ?")
    .get(request.params.id);
  response.json({ customer: {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    active: Boolean(row.is_active),
    emailVerified: Boolean(row.email_verified),
    createdAt: row.created_at,
  } });
});
app.get("/api/admin/reviews", async (_request, response) => {
  const reviews = db.prepare(`
    SELECT r.*, u.name AS customer_name, u.email AS customer_email, p.name AS product_name
    FROM reviews r
    JOIN users u ON u.id = r.user_id
    JOIN products p ON p.id = r.product_id
    ORDER BY CASE r.moderation_status WHEN 'pending' THEN 0 WHEN 'rejected' THEN 1 ELSE 2 END,
      r.created_at DESC LIMIT 500
  `).all().map((row) => ({
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    rating: row.rating,
    title: row.title,
    body: row.body,
    status: row.moderation_status,
    verifiedPurchase: Boolean(row.verified_purchase),
    createdAt: row.created_at,
  }));
  response.json({ reviews });
});
app.patch("/api/admin/reviews/:id", async (request, response) => {
  const parsed = z.object({ status: z.enum(["approved", "rejected"]) }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Choose whether to approve or reject the review." });
  const updated = db.prepare("UPDATE reviews SET moderation_status = ?, updated_at = ? WHERE id = ?")
    .run(parsed.data.status, now(), request.params.id);
  if (!updated.changes) return response.status(404).json({ message: "Review not found." });
  response.json({ id: request.params.id, status: parsed.data.status });
});
app.get("/api/admin/banners", async (_request, response) => {
  const banners = db.prepare("SELECT id, image_url AS imageUrl, public_id AS publicId, alt, href, is_active AS active, position FROM store_banners ORDER BY position, created_at DESC")
    .all().map((banner) => ({ ...banner, active: Boolean(banner.active) }));
  response.json({ banners });
});
app.post("/api/admin/banners", async (request, response) => {
  const parsed = z.object({
    imageUrl: z.string().url(),
    publicId: z.string().max(250).optional().default(""),
    alt: z.string().trim().min(2).max(250),
    href: z.string().url().or(z.literal("")).optional().default(""),
    active: z.boolean().optional().default(true),
    position: z.number().int().min(0).max(1000).optional().default(0),
  }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Banner image, alt text, link, or order is invalid." });
  const id = newId();
  const timestamp = now();
  db.prepare(`
    INSERT INTO store_banners (id, image_url, public_id, alt, href, is_active, position, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, parsed.data.imageUrl, parsed.data.publicId, parsed.data.alt, parsed.data.href,
    Number(parsed.data.active), parsed.data.position, timestamp, timestamp);
  response.status(201).json({ banner: {
    id,
    imageUrl: parsed.data.imageUrl,
    publicId: parsed.data.publicId,
    alt: parsed.data.alt,
    href: parsed.data.href,
    active: parsed.data.active,
    position: parsed.data.position,
  } });
});
app.patch("/api/admin/banners/:id", async (request, response) => {
  const parsed = z.object({
    alt: z.string().trim().min(2).max(250).optional(),
    href: z.string().url().or(z.literal("")).optional(),
    active: z.boolean().optional(),
    position: z.number().int().min(0).max(1000).optional(),
  }).strict().safeParse(request.body);
  if (!parsed.success || !Object.keys(parsed.data || {}).length) return response.status(400).json({ message: "Valid banner changes are required." });
  const current = db.prepare("SELECT * FROM store_banners WHERE id = ?").get(request.params.id);
  if (!current) return response.status(404).json({ message: "Banner not found." });
  const next = {
    alt: parsed.data.alt ?? current.alt,
    href: parsed.data.href ?? current.href,
    active: parsed.data.active === undefined ? current.is_active : Number(parsed.data.active),
    position: parsed.data.position ?? current.position,
  };
  db.prepare("UPDATE store_banners SET alt = ?, href = ?, is_active = ?, position = ?, updated_at = ? WHERE id = ?")
    .run(next.alt, next.href, next.active, next.position, now(), current.id);
  response.json({ banner: { id: current.id, ...next, active: Boolean(next.active), imageUrl: current.image_url } });
});
app.delete("/api/admin/banners/:id", async (request, response) => {
  const deleted = db.prepare("DELETE FROM store_banners WHERE id = ?").run(request.params.id);
  if (!deleted.changes) return response.status(404).json({ message: "Banner not found." });
  response.json({ success: true });
});
app.get("/api/admin/store-settings", async (_request, response) => {
  response.json({
    shipping: getStoreSetting("shipping", { configured: false, flatMinor: 0, freeThresholdMinor: null }),
    tax: getStoreSetting("tax", { configured: false, rateBps: 0 }),
    payments: getStoreSetting("payments", { codEnabled: true }),
    inventory: getStoreSetting("inventory", { lowStockThreshold: 5 }),
    website: getStoreSetting("website", defaultWebsiteSettings()),
    policies: getStoreSetting("policies", defaultPolicySettings()),
  });
});
app.patch("/api/admin/store-settings", async (request, response) => {
  const parsed = z.object({
    shipping: z.object({
      flatMinor: z.number().int().nonnegative().max(100_000_000),
      freeThresholdMinor: z.number().int().nonnegative().max(100_000_000).nullable(),
    }).strict(),
    tax: z.object({
      rateBps: z.number().int().min(0).max(10_000),
    }).strict(),
    payments: z.object({
      codEnabled: z.boolean(),
    }).strict().optional(),
    inventory: z.object({ lowStockThreshold: z.number().int().min(0).max(100_000) }).strict().optional(),
    website: z.object({
      email: z.string().trim().max(254).refine((value) => !value || z.email().safeParse(value).success),
      phone: z.string().trim().max(40),
      address: z.string().trim().max(500),
      instagram: z.string().url().or(z.literal("")),
      facebook: z.string().url().or(z.literal("")),
    }).strict().optional(),
    policies: z.object({
      shipping: z.string().trim().max(10_000),
      returns: z.string().trim().max(10_000),
      privacy: z.string().trim().max(10_000),
      terms: z.string().trim().max(10_000),
    }).strict().optional(),
  }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Shipping and tax settings are invalid." });
  saveStoreSetting("shipping", { ...parsed.data.shipping, configured: true });
  saveStoreSetting("tax", { ...parsed.data.tax, configured: true });
  if (parsed.data.payments) saveStoreSetting("payments", parsed.data.payments);
  if (parsed.data.inventory) saveStoreSetting("inventory", parsed.data.inventory);
  if (parsed.data.website) saveStoreSetting("website", parsed.data.website);
  if (parsed.data.policies) saveStoreSetting("policies", parsed.data.policies);
  response.json({
    shipping: getStoreSetting("shipping", { configured: false, flatMinor: 0, freeThresholdMinor: null }),
    tax: getStoreSetting("tax", { configured: false, rateBps: 0 }),
    payments: getStoreSetting("payments", { codEnabled: true }),
    inventory: getStoreSetting("inventory", { lowStockThreshold: 5 }),
    website: getStoreSetting("website", defaultWebsiteSettings()),
    policies: getStoreSetting("policies", defaultPolicySettings()),
  });
});
app.get("/api/admin/coupons", async (_request, response) => {
  const coupons = db.prepare("SELECT * FROM coupons WHERE code NOT IN (SELECT code FROM reward_vouchers) ORDER BY created_at DESC").all().map((coupon) => ({
    id: coupon.id,
    code: coupon.code,
    discountType: coupon.discount_type,
    discountValue: coupon.discount_value,
    minimumSubtotalMinor: coupon.minimum_subtotal_minor,
    maximumDiscountMinor: coupon.maximum_discount_minor,
    maxRedemptions: coupon.max_redemptions,
    redemptionCount: coupon.redemption_count,
    active: Boolean(coupon.active),
    expiresAt: coupon.expires_at,
  }));
  response.json({ coupons });
});
app.post("/api/admin/coupons", async (request, response) => {
  const parsed = z.object({
    code: z.string().trim().min(3).max(40).regex(/^[A-Za-z0-9_-]+$/),
    discountType: z.enum(["fixed", "percent"]),
    discountValue: z.number().int().min(1).max(100_000_000),
    minimumSubtotalMinor: z.number().int().nonnegative().default(0),
    maximumDiscountMinor: z.number().int().positive().nullable().default(null),
    maxRedemptions: z.number().int().positive().nullable().default(null),
    expiresAt: z.string().datetime().nullable().default(null),
  }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Coupon details are invalid." });
  if (parsed.data.discountType === "percent" && parsed.data.discountValue > 100) {
    return response.status(400).json({ message: "Percentage discounts cannot exceed 100%." });
  }
  const coupon = parsed.data;
  const id = newId();
  db.prepare(`
    INSERT INTO coupons
      (id, code, discount_type, discount_value, minimum_subtotal_minor, maximum_discount_minor, max_redemptions, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, coupon.code.toUpperCase(), coupon.discountType, coupon.discountValue, coupon.minimumSubtotalMinor,
    coupon.maximumDiscountMinor, coupon.maxRedemptions, coupon.expiresAt, now());
  response.status(201).json({ id, ...coupon, code: coupon.code.toUpperCase(), redemptionCount: 0, active: true });
});
app.patch("/api/admin/coupons/:id", async (request, response) => {
  const parsed = z.object({
    active: z.boolean().optional(), discountType: z.enum(["fixed", "percent"]).optional(),
    discountValue: z.number().int().positive().optional(), minimumSubtotalMinor: z.number().int().nonnegative().optional(),
    maximumDiscountMinor: z.number().int().positive().nullable().optional(),
    maxRedemptions: z.number().int().positive().nullable().optional(), expiresAt: z.string().datetime().nullable().optional(),
  }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Coupon changes are invalid." });
  const current = db.prepare("SELECT * FROM coupons WHERE id = ? AND code NOT IN (SELECT code FROM reward_vouchers)").get(request.params.id);
  if (!current) return response.status(404).json({ message: "Coupon not found." });
  const type = parsed.data.discountType ?? current.discount_type;
  const value = parsed.data.discountValue ?? current.discount_value;
  if (type === "percent" && value > 100) return response.status(400).json({ message: "Percentage discounts cannot exceed 100%." });
  const columns = { active: "active", discountType: "discount_type", discountValue: "discount_value",
    minimumSubtotalMinor: "minimum_subtotal_minor", maximumDiscountMinor: "maximum_discount_minor",
    maxRedemptions: "max_redemptions", expiresAt: "expires_at" };
  const entries = Object.entries(parsed.data).filter(([key]) => columns[key]);
  if (entries.length) db.prepare(`UPDATE coupons SET ${entries.map(([key]) => columns[key] + " = ?").join(", ")} WHERE id = ?`)
    .run(...entries.map(([, val]) => typeof val === "boolean" ? Number(val) : val), request.params.id);
  response.json({ id: request.params.id, ...parsed.data });
});
app.delete("/api/admin/coupons/:id", async (request, response) => {
  const current = db.prepare("SELECT * FROM coupons WHERE id = ? AND code NOT IN (SELECT code FROM reward_vouchers)").get(request.params.id);
  if (!current) return response.status(404).json({ message: "Coupon not found." });
  if (current.redemption_count) {
    db.prepare("UPDATE coupons SET active = 0 WHERE id = ?").run(current.id);
    return response.json({ deleted: false, active: false });
  }
  db.prepare("DELETE FROM coupons WHERE id = ?").run(current.id);
  response.json({ deleted: true });
});
app.get("/api/admin/users", requireSuperAdmin, async (_request, response) => {
  const admins = db.prepare(`
    SELECT id, name, email, is_super_admin, is_active, created_at
    FROM users WHERE role = 'admin' ORDER BY is_super_admin DESC, created_at
  `).all().map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.is_super_admin ? "super_admin" : "admin",
    active: Boolean(row.is_active),
    createdAt: row.created_at,
  }));
  response.json({ admins });
});
app.post("/api/admin/users", requireSuperAdmin, async (request, response) => {
  const parsed = z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().email().max(254),
    password: z.string().min(12).max(128),
    confirmPassword: z.string().min(12).max(128),
  }).refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  }).safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Enter a valid name, email, and matching passwords with at least 12 characters." });
  const email = parsed.data.email.toLowerCase();
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) {
    return response.status(409).json({ message: "An account with this email already exists." });
  }
  const passwordHash = await hashPassword(parsed.data.password);
  const id = newId();
  const timestamp = now();
  db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'admin', ?, ?)
  `).run(id, parsed.data.name, email, passwordHash, timestamp, timestamp);
  response.status(201).json({
    admin: { id, name: parsed.data.name, email, role: "admin", active: true, createdAt: timestamp },
  });
});
app.patch("/api/admin/users/:id", requireSuperAdmin, async (request, response) => {
  if (!/^[a-f\d]{24}$/i.test(request.params.id)) return response.status(400).json({ message: "Invalid admin ID." });
  const parsed = z.object({ active: z.boolean() }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Choose whether this admin account should be active." });
  const timestamp = now();
  const updated = db.prepare(`
    UPDATE users SET is_active = ?, auth_version = auth_version + 1, updated_at = ?
    WHERE id = ? AND role = 'admin' AND is_super_admin = 0
  `).run(Number(parsed.data.active), timestamp, request.params.id);
  if (!updated.changes) return response.status(404).json({ message: "Admin account not found." });
  const row = db.prepare("SELECT id, name, email, is_active, created_at FROM users WHERE id = ?").get(request.params.id);
  response.json({
    admin: { id: row.id, name: row.name, email: row.email, role: "admin", active: Boolean(row.is_active), createdAt: row.created_at },
  });
});
app.get("/api/admin/products", async (_request, response) => {
  response.json({ products: db.prepare("SELECT * FROM products ORDER BY created_at DESC").all().map(productFromRow) });
});
const productImageSchema = z.object({
  url: z.union([
    z.string().url(),
    z.string().regex(/^\/uploads\/[a-f\d]{32}\.(?:jpg|png|webp|avif)$/i),
  ]),
  publicId: z.string().optional(),
  alt: z.string().max(250).optional(),
});
function ensureProductTaxonomy(categoryName, subcategoryName) {
  const timestamp = now();
  let category = db.prepare("SELECT id FROM categories WHERE name = ? COLLATE NOCASE").get(categoryName);
  if (!category) {
    const categoryId = newId();
    db.prepare("INSERT INTO categories (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)")
      .run(categoryId, categoryName, timestamp, timestamp);
    category = { id: categoryId };
  }
  if (subcategoryName) {
    db.prepare("INSERT OR IGNORE INTO subcategories (id, category_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")
      .run(newId(), category.id, subcategoryName, timestamp, timestamp);
  }
}
app.post("/api/admin/products", async (request, response) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(180),
    slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    description: z.string().trim().min(5).max(12000),
    category: z.string().trim().min(2).max(80),
    subcategory: z.string().trim().max(80).default(""),
    brand: z.string().trim().max(100).default(""),
    priceMinor: z.number().int().nonnegative(),
    compareAtPriceMinor: z.number().int().positive().nullable().default(null),
    stockQuantity: z.number().int().nonnegative(),
    tags: z.array(z.string().trim().max(40)).max(30).default([]),
    specifications: z.record(z.string(), z.string().max(500)).default({}),
    publicationStatus: z.enum(["draft", "published"]).default("published"),
    images: z.array(productImageSchema).max(12).default([]),
    ingredients: z.string().trim().max(4000).default(""),
    allergens: z.string().trim().max(1000).default(""),
    servingSize: z.string().trim().max(120).default(""),
    shelfLife: z.string().trim().max(120).default(""),
    prepLeadHours: z.number().int().min(0).max(168).default(0),
    storageInstructions: z.string().trim().max(1000).default(""),
    occasionTags: z.array(z.string().trim().max(40)).max(20).default([]),
    isBundle: z.boolean().default(false),
  }).safeParse(request.body);
  if (!schema.success) return response.status(400).json({ message: "Product details are invalid." });
  if (schema.data.compareAtPriceMinor !== null && schema.data.compareAtPriceMinor <= schema.data.priceMinor) {
    return response.status(400).json({ message: "Compare-at price must be greater than the selling price." });
  }
  const product = createProduct(schema.data);
  ensureProductTaxonomy(product.category, product.subcategory);
  response.status(201).json({ product });
});
app.patch("/api/admin/products/:id", async (request, response) => {
  if (!/^[a-f\d]{24}$/i.test(request.params.id)) return response.status(400).json({ message: "Invalid product ID." });
  const parsed = z.object({
    name: z.string().trim().min(2).max(180).optional(),
    slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
    description: z.string().trim().min(5).max(12000).optional(),
    category: z.string().trim().min(2).max(80).optional(),
    subcategory: z.string().trim().max(80).optional(),
    brand: z.string().trim().max(100).optional(),
    priceMinor: z.number().int().nonnegative().optional(),
    compareAtPriceMinor: z.number().int().positive().nullable().optional(),
    stockQuantity: z.number().int().nonnegative().optional(),
    tags: z.array(z.string().trim().max(40)).max(30).optional(),
    specifications: z.record(z.string(), z.string().max(500)).optional(),
    images: z.array(productImageSchema).max(12).optional(),
    publicationStatus: z.enum(["draft", "published", "archived"]).optional(),
    ingredients: z.string().trim().max(4000).optional(),
    allergens: z.string().trim().max(1000).optional(),
    servingSize: z.string().trim().max(120).optional(),
    shelfLife: z.string().trim().max(120).optional(),
    prepLeadHours: z.number().int().min(0).max(168).optional(),
    storageInstructions: z.string().trim().max(1000).optional(),
    occasionTags: z.array(z.string().trim().max(40)).max(20).optional(),
    isBundle: z.boolean().optional(),
  }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Product changes are invalid." });
  const currentProduct = productFromRow(db.prepare("SELECT * FROM products WHERE id = ?").get(request.params.id));
  if (!currentProduct) return response.status(404).json({ message: "Product not found." });
  const effectivePrice = parsed.data.priceMinor ?? currentProduct.priceMinor;
  const effectiveComparePrice = Object.hasOwn(parsed.data, "compareAtPriceMinor")
    ? parsed.data.compareAtPriceMinor
    : currentProduct.compareAtPriceMinor;
  if (effectiveComparePrice !== null && effectiveComparePrice !== undefined && effectiveComparePrice <= effectivePrice) {
    return response.status(400).json({ message: "Compare-at price must be greater than the selling price." });
  }
  const product = updateProduct(request.params.id, parsed.data);
  if (!product) return response.status(404).json({ message: "Product not found." });
  ensureProductTaxonomy(product.category, product.subcategory);
  recordAudit(db, request.user.id, "update_product", "product", product.id, { name: product.name });
  response.json({ product });
});
app.delete("/api/admin/products/:id", async (request, response) => {
  if (!/^[a-f\d]{24}$/i.test(request.params.id)) return response.status(400).json({ message: "Invalid product ID." });
  const product = updateProduct(request.params.id, { publicationStatus: "archived" });
  if (!product) return response.status(404).json({ message: "Product not found." });
  response.json({ product });
});
app.get("/api/admin/orders", async (_request, response) => {
  response.json({ orders: db.prepare("SELECT * FROM orders ORDER BY created_at DESC LIMIT 200").all()
    .map((row) => orderFromRow(row, { withUser: true })) });
});
app.patch("/api/admin/orders/:id/acknowledge", async (request, response) => {
  if (!/^[a-f\d]{24}$/i.test(request.params.id)) return response.status(400).json({ message: "Invalid order ID." });
  const current = db.prepare("SELECT * FROM orders WHERE id = ?").get(request.params.id);
  if (!current) return response.status(404).json({ message: "Order not found." });
  if (current.admin_acknowledged_at) {
    return response.json({ order: orderFromRow(current, { withUser: true }) });
  }
  const timestamp = now();
  const updated = db.prepare(`
    UPDATE orders SET admin_acknowledged_at = ?, updated_at = ?
    WHERE id = ? AND admin_acknowledged_at IS NULL
      AND status IN ('paid', 'processing', 'shipped', 'delivered')
      AND payment_status != 'refunded'
      AND (payment_method = 'cod' OR payment_status = 'paid')
  `).run(timestamp, timestamp, request.params.id);
  const row = db.prepare("SELECT * FROM orders WHERE id = ?").get(request.params.id);
  if (!updated.changes && !row?.admin_acknowledged_at) {
    return response.status(409).json({ message: "Only booked orders can be acknowledged." });
  }
  const order = orderFromRow(row, { withUser: true });
  if (updated.changes) await notifyOrderEvent(db, order, "confirmed");
  response.json({ order });
});
app.patch("/api/admin/orders/:id/payment-status", async (request, response) => {
  const parsed = z.object({ status: z.enum(["paid", "refunded"]) }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Choose a valid payment status." });
  if (!/^[a-f\d]{24}$/i.test(request.params.id)) return response.status(400).json({ message: "Invalid order ID." });
  const updated = parsed.data.status === "paid"
    ? db.prepare(`
      UPDATE orders SET payment_status = 'paid', updated_at = ?
      WHERE id = ? AND payment_method = 'cod' AND payment_status = 'pending'
        AND status = 'delivered'
    `).run(now(), request.params.id)
    : db.prepare(`
      UPDATE orders SET payment_status = 'refunded', updated_at = ?
      WHERE id = ? AND payment_status = 'paid'
        AND status IN ('cancelled', 'delivered')
        AND EXISTS (
          SELECT 1 FROM customer_requests r WHERE r.order_id = orders.id
            AND r.type IN ('cancellation', 'return', 'refund') AND r.status = 'approved'
        )
    `).run(now(), request.params.id);
  if (!updated.changes) return response.status(409).json({ message: parsed.data.status === "paid"
    ? "This COD payment cannot be marked paid in its current state."
    : "A refund can only be recorded for an approved cancellation, return, or refund request after it has been processed." });
  if (parsed.data.status === "paid") {
    db.prepare("UPDATE orders SET cod_collected_at = ? WHERE id = ?").run(now(), request.params.id);
  }
  if (parsed.data.status === "refunded") reverseOrderRewards(db, request.params.id, now());
  const order = orderFromRow(db.prepare("SELECT * FROM orders WHERE id = ?").get(request.params.id));
  if (parsed.data.status === "paid") {
    awardCollectedOrder(db, order, now());
    await notifyOrderEvent(db, { ...order, user: db.prepare("SELECT email FROM users WHERE id = ?").get(order.user) }, "cod_collected");
  }
  response.json({ order });
});
app.get("/api/admin/customer-requests", async (_request, response) => {
  const requests = db.prepare(`
    SELECT r.*, o.order_number, o.total_minor, o.id AS joined_order_id, o.payment_status,
      u.name AS customer_name, u.email AS customer_email
    FROM customer_requests r
    JOIN orders o ON o.id = r.order_id
    JOIN users u ON u.id = r.user_id
    ORDER BY r.created_at DESC LIMIT 200
  `).all().map((row) => ({
    id: row.id,
    orderId: row.joined_order_id,
    orderNumber: row.order_number,
    totalMinor: row.total_minor,
    paymentStatus: row.payment_status,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    type: row.type,
    reason: row.reason,
    status: row.status,
    createdAt: row.created_at,
  }));
  response.json({ requests });
});
app.patch("/api/admin/customer-requests/:id", async (request, response) => {
  const parsed = z.object({ status: z.enum(["under_review", "approved", "rejected", "resolved"]) }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Choose a valid request status." });
  if (!/^[a-f\d]{24}$/i.test(request.params.id)) return response.status(400).json({ message: "Invalid request ID." });
  const current = db.prepare(`
    SELECT r.*, o.status AS order_status, o.coupon_code FROM customer_requests r
    JOIN orders o ON o.id = r.order_id WHERE r.id = ?
  `).get(request.params.id);
  if (!current) return response.status(404).json({ message: "Customer request not found." });
  if (parsed.data.status === "approved" && current.type === "cancellation") {
    const processCancellation = db.transaction(() => {
      const changed = db.prepare(`
        UPDATE orders SET status = 'cancelled', updated_at = ?
        WHERE id = ? AND status IN ('pending_payment', 'paid', 'processing')
      `).run(now(), current.order_id);
      if (!changed.changes) return false;
      const items = db.prepare("SELECT product_id, variant_id, quantity FROM order_items WHERE order_id = ?").all(current.order_id);
      for (const item of items) restoreLineStock(item);
      if (current.coupon_code) {
        db.prepare("UPDATE coupons SET redemption_count = MAX(0, redemption_count - 1) WHERE code = ? COLLATE NOCASE")
          .run(current.coupon_code);
      }
      db.prepare("UPDATE customer_requests SET status = 'approved', updated_at = ? WHERE id = ?")
        .run(now(), current.id);
      return true;
    });
    if (!processCancellation.immediate()) return response.status(409).json({ message: "This order can no longer be cancelled." });
  } else {
    const updated = db.prepare("UPDATE customer_requests SET status = ?, updated_at = ? WHERE id = ?")
      .run(parsed.data.status, now(), current.id);
    if (!updated.changes) return response.status(404).json({ message: "Customer request not found." });
  }
  response.json({ id: request.params.id, status: parsed.data.status });
});
app.get("/api/admin/contact-messages", async (_request, response) => {
  const messages = db.prepare("SELECT id, name, email, message, status, created_at AS createdAt FROM contact_messages ORDER BY created_at DESC LIMIT 200").all();
  response.json({ messages });
});
app.patch("/api/admin/contact-messages/:id", async (request, response) => {
  const parsed = z.object({ status: z.enum(["read", "closed"]) }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Choose a valid message status." });
  const result = db.prepare("UPDATE contact_messages SET status = ? WHERE id = ?").run(parsed.data.status, request.params.id);
  if (!result.changes) return response.status(404).json({ message: "Contact message not found." });
  response.json({ id: request.params.id, status: parsed.data.status });
});
app.post("/api/contact", rateLimit({
  windowMs: 15 * 60_000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
}), async (request, response) => {
  const parsed = z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().email().max(254),
    message: z.string().trim().min(10).max(5000),
  }).strict().safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Enter your name, a valid email address, and a message of at least 10 characters." });
  const id = newId();
  const timestamp = now();
  db.prepare("INSERT INTO contact_messages (id, name, email, message, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, parsed.data.name, parsed.data.email.toLowerCase(), parsed.data.message, timestamp);
  response.status(201).json({ message: "Your message has been received. The store team will follow up." });
});
app.patch("/api/admin/orders/:id/status", async (request, response) => {
  const parsed = z.object({ status: z.enum(["processing", "shipped", "delivered"]) }).safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: "Invalid order status." });
  if (!/^[a-f\d]{24}$/i.test(request.params.id)) return response.status(400).json({ message: "Invalid order ID." });
  const current = db.prepare("SELECT * FROM orders WHERE id = ?").get(request.params.id);
  if (!current || !canTransitionFulfilment(current.status, parsed.data.status)) {
    return response.status(409).json({ message: "Order is not in a state that can move to the requested status." });
  }
  if (current.payment_method === "cod" && !current.admin_acknowledged_at) {
    return response.status(409).json({ message: "Confirm the COD order before updating delivery." });
  }
  if (current.delivery_outcome === "failed" && parsed.data.status === "delivered") {
    return response.status(409).json({ message: "Record a new delivery attempt before marking this order delivered." });
  }
  const outcome = parsed.data.status === "shipped" ? "out_for_delivery" : parsed.data.status === "delivered" ? "delivered" : "pending";
  const updated = db.prepare("UPDATE orders SET status = ?, delivery_outcome = ?, delivery_note = '', updated_at = ? WHERE id = ? AND status = ?")
    .run(parsed.data.status, outcome, now(), request.params.id, current.status);
  const order = updated.changes ? orderFromRow(db.prepare("SELECT * FROM orders WHERE id = ?").get(request.params.id), { withUser: true }) : null;
  if (!order) return response.status(409).json({ message: "Order is not in a state that can move to the requested status." });
  recordAudit(db, request.user.id, "order_status", "order", order.id, { from: current.status, to: parsed.data.status });
  await notifyOrderEvent(db, order, parsed.data.status);
  response.json({ order });
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_request, file, callback) => {
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.mimetype)) {
      return callback(new Error("Only JPEG, PNG, WebP, or AVIF images are allowed."));
    }
    callback(null, true);
  },
});
app.post("/api/customer/avatar", requireAuth, upload.single("image"), async (request, response, next) => {
  try {
    if (!request.file) return response.status(400).json({ message: "Choose a profile image." });
    const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" }[request.file.mimetype];
    if (!extension) return response.status(400).json({ message: "Choose a supported image." });
    const filename = `avatar-${newId()}.${extension}`;
    await fs.promises.writeFile(path.join(localMediaDirectory, filename), request.file.buffer, { flag: "wx" });
    const avatarUrl = `/uploads/${filename}`;
    db.prepare("UPDATE users SET avatar_url = ?, updated_at = ? WHERE id = ?").run(avatarUrl, now(), request.user.id);
    response.status(201).json({ avatarUrl });
  } catch (error) { next(error); }
});
app.delete("/api/customer/avatar", requireAuth, (request, response) => {
  db.prepare("UPDATE users SET avatar_url = '', updated_at = ? WHERE id = ?").run(now(), request.user.id);
  response.json({ avatarUrl: "" });
});
app.post("/api/admin/media", requireAuth, requireAdmin, upload.single("image"), async (request, response, next) => {
  try {
    if (!request.file) return response.status(400).json({ message: "Image file is required." });
    if (!hasCloudinaryConfig() && !isProduction) {
      const extension = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
        "image/avif": "avif",
      }[request.file.mimetype];
      if (!extension) return response.status(400).json({ message: "Only JPEG, PNG, WebP, or AVIF images are allowed." });
      const filename = `${crypto.randomBytes(16).toString("hex")}.${extension}`;
      await fs.promises.writeFile(path.join(localMediaDirectory, filename), request.file.buffer, { flag: "wx" });
      return response.status(201).json({ url: `/uploads/${filename}`, publicId: `local/${filename}` });
    }
    const cloudinary = getCloudinary();
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({ folder: "friends-bakery/products", resource_type: "image" }, (error, uploaded) => {
        if (error) reject(error);
        else resolve(uploaded);
      });
      stream.end(request.file.buffer);
    });
    response.status(201).json({ url: result.secure_url, publicId: result.public_id });
  } catch (error) {
    next(error);
  }
});

app.use("/uploads", express.static(localMediaDirectory, {
  dotfiles: "deny",
  index: false,
  maxAge: "1d",
  immutable: true,
  fallthrough: false,
}));

if (isProduction && fs.existsSync(clientDist)) {
  app.use(express.static(clientDist, { index: false, maxAge: "1h" }));
  app.get("/{*path}", (_request, response) => response.sendFile(path.join(clientDist, "index.html")));
}

app.use((error, _request, response, next) => {
  void next;
  if (error instanceof multer.MulterError) {
    return response.status(400).json({ message: error.code === "LIMIT_FILE_SIZE" ? "Image exceeds the 5 MB limit." : "Image upload was rejected." });
  }
  const isDuplicate = error.code === "SQLITE_CONSTRAINT_UNIQUE" || error.code === "SQLITE_CONSTRAINT_PRIMARYKEY";
  const status = Number(error.status) || (isDuplicate ? 409 : 500);
  if (isDuplicate) return response.status(409).json({ message: "A record with that email or slug already exists." });
  if (status >= 500) console.error("API error:", error.message);
  response.status(status).json({ message: status >= 500 ? "The request could not be completed." : error.message });
});

const reservationCleanup = setInterval(async () => {
  try {
    const timestamp = now();
    const expired = db.prepare(`
      SELECT id, coupon_code FROM orders WHERE status = 'pending_payment' AND reservation_expires_at <= ?
      ORDER BY reservation_expires_at LIMIT 100
    `).all(timestamp);
    const releaseExpired = db.transaction((orderIds) => {
      for (const candidate of orderIds) {
        const order = db.prepare(`
          UPDATE orders SET status = 'cancelled', updated_at = ?
          WHERE id = ? AND status = 'pending_payment' AND reservation_expires_at <= ?
        `).run(now(), candidate.id, now());
        if (!order.changes) continue;
        const items = db.prepare("SELECT product_id, variant_id, quantity FROM order_items WHERE order_id = ?").all(candidate.id);
        for (const item of items) restoreLineStock(item);
        if (candidate.coupon_code) {
          db.prepare("UPDATE coupons SET redemption_count = MAX(0, redemption_count - 1) WHERE code = ? COLLATE NOCASE")
            .run(candidate.coupon_code);
        }
      }
    });
    releaseExpired.immediate(expired);
  } catch (error) {
    console.error("Could not release expired order reservations:", error.message);
  }
}, 60_000);
reservationCleanup.unref();

app.listen(port, "0.0.0.0", () => console.log(`Express API listening on http://localhost:${port}`));
