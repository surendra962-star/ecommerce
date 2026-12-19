import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "friends-bakery-session-restart-"));
const databasePath = path.join(tempDirectory, "store.sqlite");
const port = 44000 + Math.floor(Math.random() * 10000);
const email = "session-restart-owner@example.com";
const password = "SessionRestartPass123!";
const env = {
  ...process.env,
  SQLITE_DB_PATH: databasePath,
  LOCAL_MEDIA_DIR: path.join(tempDirectory, "uploads"),
  API_PORT: String(port),
  JWT_SECRET: "",
  NODE_ENV: "development",
  CLIENT_ORIGIN: "http://localhost:3000",
};
const baseUrl = `http://127.0.0.1:${port}`;
let server;
let serverOutput = "";
let cookie;

async function startServer() {
  serverOutput = "";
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
}

async function stopServer() {
  if (!server || server.exitCode !== null) return;
  server.kill("SIGTERM");
  await new Promise((resolve) => server.once("exit", resolve));
}

describe("development authentication sessions", () => {
  beforeAll(async () => {
    const owner = spawnSync(process.execPath, [
      "scripts/create-admin.mjs",
      email,
      password,
      "Session Restart Owner",
    ], { cwd: process.cwd(), env, encoding: "utf8" });
    expect(owner.status, owner.stderr || owner.stdout).toBe(0);

    await startServer();
    const login = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    expect(login.status).toBe(200);
    cookie = login.headers.get("set-cookie")?.split(";")[0];
    expect(cookie).toBeTruthy();
    await stopServer();
  }, 20_000);

  afterAll(async () => {
    await stopServer();
    fs.rmSync(tempDirectory, { recursive: true, force: true });
  });

  it("keeps a valid session after the development API restarts", async () => {
    await startServer();
    const response = await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie } });
    expect(response.status).toBe(200);
    expect((await response.json()).user.email).toBe(email);
  }, 20_000);
});
