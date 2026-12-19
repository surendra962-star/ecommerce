import crypto from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import Razorpay from "razorpay";
import { Resend } from "resend";

export function getRazorpay() {
  const { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } = process.env;
  if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
    const error = new Error("Razorpay is not configured. Add test keys to the server environment.");
    error.status = 503;
    throw error;
  }
  return new Razorpay({ key_id: RAZORPAY_KEY_ID, key_secret: RAZORPAY_KEY_SECRET });
}

export function hasCloudinaryConfig() {
  return Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
}

export function getCloudinary() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!hasCloudinaryConfig()) {
    const error = new Error("Cloudinary image storage is not configured.");
    error.status = 503;
    throw error;
  }
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  });
  return cloudinary;
}

export function verifyRazorpaySignature(orderId, paymentId, signature) {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret || !signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest();
  let actual;
  try {
    actual = Buffer.from(signature, "hex");
  } catch {
    return false;
  }
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export function verifyWebhookSignature(rawBody, signature) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest();
  const actual = Buffer.from(signature, "hex");
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export async function sendOrderEmail({ to, orderNumber, totalMinor, currency = "INR" }) {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM_ADDRESS) {
    return { sent: false, reason: "email_not_configured" };
  }
  const resend = new Resend(process.env.RESEND_API_KEY);
  const total = new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(totalMinor / 100);
  const { error } = await resend.emails.send({
    from: process.env.EMAIL_FROM_ADDRESS,
    to,
    subject: `Friend’s Bakery order ${orderNumber} confirmed`,
    html: `<p>Thank you for ordering from Friend’s Bakery. Your order <strong>${orderNumber}</strong> is confirmed.</p><p>Total: ${total}</p>`,
  });
  if (error) throw new Error(`Could not send order email: ${error.message}`);
  return { sent: true };
}

export async function sendAdminPasswordResetEmail({ to, resetUrl }) {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM_ADDRESS) {
    const error = new Error("Password reset email is not configured.");
    error.status = 503;
    throw error;
  }
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: process.env.EMAIL_FROM_ADDRESS,
    to,
    subject: "Reset your Friend’s Bakery admin password",
    html: `<p>A password reset was requested for your Friend’s Bakery admin account.</p><p><a href="${resetUrl}">Reset your password</a></p><p>This link expires in 15 minutes and can only be used once. If you did not request this, you can ignore this email.</p>`,
  });
  if (error) throw new Error(`Could not send admin password reset email: ${error.message}`);
}

export async function sendCustomerEmail({ to, subject, message, actionUrl, actionLabel }) {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM_ADDRESS) {
    const error = new Error("Customer email delivery is not configured.");
    error.status = 503;
    throw error;
  }
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: process.env.EMAIL_FROM_ADDRESS,
    to,
    subject,
    html: `<p>${message}</p><p><a href="${actionUrl}">${actionLabel}</a></p><p>If you did not request this, you can ignore this email.</p>`,
  });
  if (error) throw new Error(`Could not send customer email: ${error.message}`);
}
