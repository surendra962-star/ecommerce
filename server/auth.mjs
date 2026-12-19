import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import jwt from "jsonwebtoken";
import { db, userFromRow } from "./database.mjs";

export const sessionCookieName = "friends_bakery_session";
const tokenOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

let developmentSecret;

function getDevelopmentSecret() {
  if (developmentSecret) return developmentSecret;
  const serverDirectory = path.dirname(fileURLToPath(import.meta.url));
  const databasePath = process.env.SQLITE_DB_PATH
    ? path.resolve(process.env.SQLITE_DB_PATH)
    : path.resolve(serverDirectory, "../data/friends-bakery.sqlite");
  const secretPath = path.join(path.dirname(databasePath), ".jwt-secret");
  fs.mkdirSync(path.dirname(secretPath), { recursive: true, mode: 0o700 });
  try {
    developmentSecret = fs.readFileSync(secretPath, "utf8").trim();
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    const generatedSecret = crypto.randomBytes(32).toString("base64url");
    try {
      fs.writeFileSync(secretPath, `${generatedSecret}\n`, { encoding: "utf8", flag: "wx", mode: 0o600 });
      developmentSecret = generatedSecret;
    } catch (writeError) {
      if (writeError.code !== "EEXIST") throw writeError;
      developmentSecret = fs.readFileSync(secretPath, "utf8").trim();
    }
  }
  return developmentSecret;
}

function getSecret() {
  const secret = process.env.JWT_SECRET || (process.env.NODE_ENV !== "production" ? getDevelopmentSecret() : "");
  if (!secret || secret.length < 32) {
    const error = new Error("JWT_SECRET must be configured with at least 32 characters.");
    error.status = 503;
    throw error;
  }
  return secret;
}

export function setSessionCookie(response, userId, authVersion = 0) {
  const token = jwt.sign({ sub: userId, ver: authVersion }, getSecret(), { expiresIn: "7d", issuer: "friends-bakery" });
  response.cookie(sessionCookieName, token, tokenOptions);
}

export function clearSessionCookie(response) {
  response.clearCookie(sessionCookieName, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

export async function requireAuth(request, response, next) {
  try {
    const token = request.cookies?.[sessionCookieName];
    if (!token) return response.status(401).json({ message: "Sign-in is required." });
    const payload = jwt.verify(token, getSecret(), { issuer: "friends-bakery" });
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(payload.sub);
    if (!row || !row.is_active || Number(payload.ver ?? 0) !== Number(row.auth_version)) {
      return response.status(401).json({ message: "Session is no longer valid." });
    }
    const user = userFromRow(row);
    request.user = user;
    next();
  } catch (error) {
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
      return response.status(401).json({ message: "Please sign in again." });
    }
    next(error);
  }
}

export function optionalAuth(request, response, next) {
  if (!request.cookies?.[sessionCookieName]) return next();
  return requireAuth(request, response, next);
}

export function requireAdmin(request, response, next) {
  if (!["admin", "super_admin"].includes(request.user?.role)) {
    return response.status(403).json({ message: "Administrator access is required." });
  }
  next();
}

export function requireSuperAdmin(request, response, next) {
  if (request.user?.role !== "super_admin") {
    return response.status(403).json({ message: "Owner access is required." });
  }
  next();
}
