import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";

const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "common-goods-admin-auth-"));
const databasePath = path.join(tempDirectory, "store.sqlite");
const port = 44000 + Math.floor(Math.random() * 10000);
const ownerEmail = "owner-auth-test@example.com";
const ownerPassword = "InitialOwnerPass123!";
const env = {
  ...process.env,
  SQLITE_DB_PATH: databasePath,
  API_PORT: String(port),
  JWT_SECRET: "integration-test-secret-with-at-least-thirty-two-characters",
  CLIENT_ORIGIN: "http://localhost:5173",
  RESEND_API_KEY: "",
  EMAIL_FROM_ADDRESS: "",
};
let server;
let serverOutput = "";
let database;
const baseUrl = `http://127.0.0.1:${port}`;

async function request(url, options = {}) {
  const response = await fetch(`${baseUrl}${url}`, options);
  return { response, body: await response.json() };
}

function sessionCookie(response) {
  return response.headers.get("set-cookie")?.split(";")[0];
}

describe("administrator authentication", () => {
  beforeAll(async () => {
    const owner = spawnSync(process.execPath, [
      "scripts/create-admin.mjs",
      ownerEmail,
      ownerPassword,
      "Auth Test Owner",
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
  }, 20_000);

  afterAll(async () => {
    database?.close();
    if (server && server.exitCode === null) {
      server.kill("SIGTERM");
      await new Promise((resolve) => server.once("exit", resolve));
    }
    fs.rmSync(tempDirectory, { recursive: true, force: true });
  });

  it("restricts admin creation, supports password changes and consumes reset tokens once", async () => {
    const ownerLogin = await request("/api/admin/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: ownerEmail, password: ownerPassword }),
    });
    expect(ownerLogin.response.status).toBe(200);
    expect(ownerLogin.body.user.role).toBe("super_admin");
    const ownerCookie = sessionCookie(ownerLogin.response);
    const resetWithoutEmail = await request("/api/admin/auth/forgot-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: ownerEmail }),
    });
    expect(resetWithoutEmail.response.status).toBe(202);
    expect(resetWithoutEmail.body.resetUrl).toContain("/admin/reset-password?token=");

    const createAdmin = await request("/api/admin/users", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: ownerCookie },
      body: JSON.stringify({
        name: "Store Admin",
        email: "staff-auth-test@example.com",
        password: "InitialStaffPass123!",
        confirmPassword: "InitialStaffPass123!",
      }),
    });
    expect(createAdmin.response.status).toBe(201);
    expect(createAdmin.body.admin.role).toBe("admin");

    const staffLogin = await request("/api/admin/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "staff-auth-test@example.com", password: "InitialStaffPass123!" }),
    });
    expect(staffLogin.response.status).toBe(200);
    const staffCookie = sessionCookie(staffLogin.response);
    const forbiddenManagement = await request("/api/admin/users", { headers: { cookie: staffCookie } });
    expect(forbiddenManagement.response.status).toBe(403);

    const changedPassword = await request("/api/admin/auth/password", {
      method: "PATCH",
      headers: { "content-type": "application/json", cookie: staffCookie },
      body: JSON.stringify({
        currentPassword: "InitialStaffPass123!",
        newPassword: "ChangedStaffPass123!",
        confirmPassword: "ChangedStaffPass123!",
      }),
    });
    expect(changedPassword.response.status).toBe(200);
    const oldSession = await request("/api/admin/products", { headers: { cookie: staffCookie } });
    expect(oldSession.response.status).toBe(401);

    const staff = database.prepare("SELECT id FROM users WHERE email = ?").get("staff-auth-test@example.com");
    const resetToken = crypto.randomBytes(32).toString("hex");
    database.prepare(`
      INSERT INTO admin_password_resets (token_hash, user_id, expires_at, created_at)
      VALUES (?, ?, ?, ?)
    `).run(
      crypto.createHash("sha256").update(resetToken).digest("hex"),
      staff.id,
      new Date(Date.now() + 15 * 60_000).toISOString(),
      new Date().toISOString(),
    );
    const resetBody = {
      token: resetToken,
      password: "ResetStaffPass123!",
      confirmPassword: "ResetStaffPass123!",
    };
    const reset = await request("/api/admin/auth/reset-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(resetBody),
    });
    expect(reset.response.status).toBe(200);
    const replay = await request("/api/admin/auth/reset-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(resetBody),
    });
    expect(replay.response.status).toBe(400);

    const expiredToken = crypto.randomBytes(32).toString("hex");
    database.prepare(`
      INSERT INTO admin_password_resets (token_hash, user_id, expires_at, created_at)
      VALUES (?, ?, ?, ?)
    `).run(
      crypto.createHash("sha256").update(expiredToken).digest("hex"),
      staff.id,
      new Date(Date.now() - 60_000).toISOString(),
      new Date().toISOString(),
    );
    const expiredReset = await request("/api/admin/auth/reset-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...resetBody, token: expiredToken }),
    });
    expect(expiredReset.response.status).toBe(400);

    const deactivated = await request(`/api/admin/users/${staff.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", cookie: ownerCookie },
      body: JSON.stringify({ active: false }),
    });
    expect(deactivated.response.status).toBe(200);
    const disabledLogin = await request("/api/admin/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "staff-auth-test@example.com", password: "ResetStaffPass123!" }),
    });
    expect(disabledLogin.response.status).toBe(401);

    const regularOwnerLogin = await request("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: ownerEmail, password: ownerPassword }),
    });
    expect(regularOwnerLogin.response.status).toBe(401);
  }, 20_000);
});
