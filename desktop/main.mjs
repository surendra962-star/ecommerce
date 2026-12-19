import { app, BrowserWindow, Menu, Notification, Tray, dialog, nativeImage, shell } from "electron";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const desktopDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(desktopDirectory, "..");
const isDev = process.env.DESKTOP_DEV === "1";
const apiPort = Number(process.env.API_PORT || 4000);

dotenv.config({ path: path.join(projectRoot, ".env.local") });
dotenv.config({ path: path.join(projectRoot, ".env") });

let apiProcess = null;
let mainWindow = null;
let tray = null;
const shownNotificationIds = new Set();

function userDataPath(...parts) {
  return path.join(app.getPath("userData"), ...parts);
}

function resolveNodeBinary() {
  const candidates = [
    process.env.npm_node_execpath,
    process.env.NODE_BINARY,
    process.execPath.includes("node") ? process.execPath : null,
    "/usr/local/bin/node",
    "/opt/homebrew/bin/node",
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && path.basename(candidate).includes("node") && !candidate.toLowerCase().includes("electron")) {
      return candidate;
    }
  }
  return "node";
}

function desktopEnv() {
  fs.mkdirSync(userDataPath("backups"), { recursive: true });
  const secretPath = userDataPath("desktop-alert.secret");
  let secret = process.env.DESKTOP_ALERT_SECRET;
  if (!secret) {
    if (fs.existsSync(secretPath)) secret = fs.readFileSync(secretPath, "utf8").trim();
    else {
      secret = crypto.randomBytes(32).toString("hex");
      fs.writeFileSync(secretPath, secret, { mode: 0o600 });
    }
  }
  const origin = isDev ? "http://localhost:3000" : `http://127.0.0.1:${apiPort}`;
  return {
    ...process.env,
    ELECTRON_RUN: "1",
    API_PORT: String(apiPort),
    CLIENT_ORIGIN: origin,
    PUBLIC_APP_URL: origin,
    SQLITE_DB_PATH: process.env.SQLITE_DB_PATH || userDataPath("friends-bakery.sqlite"),
    SQLITE_BACKUP_DIR: process.env.SQLITE_BACKUP_DIR || userDataPath("backups"),
    DESKTOP_ALERT_SECRET: secret,
    NODE_ENV: isDev ? (process.env.NODE_ENV || "development") : "production",
  };
}

function startApi(env) {
  const nodeBinary = resolveNodeBinary();
  const serverEntry = path.join(projectRoot, "server", "index.mjs");
  apiProcess = spawn(nodeBinary, [serverEntry], {
    cwd: projectRoot,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  apiProcess.stdout.on("data", (chunk) => process.stdout.write(chunk));
  apiProcess.stderr.on("data", (chunk) => process.stderr.write(chunk));
  apiProcess.on("exit", (code) => {
    if (code && !app.isQuiting) {
      dialog.showErrorBox("Friend’s Bakery API stopped", `The store API exited with code ${code}.`);
    }
  });
}

async function waitForHealth(origin, attempts = 80) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(`${origin}/api/health`);
      if (response.ok) return response.json();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }
  throw new Error("The bakery API did not become healthy. Check Node.js, the database path, and the terminal log.");
}

function createWindow(storeUrl) {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 980,
    minHeight: 700,
    title: "Friend’s Bakery",
    backgroundColor: "#fff7eb",
    webPreferences: {
      preload: path.join(desktopDirectory, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  mainWindow.loadURL(storeUrl);
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function openPath(pathname) {
  const origin = isDev ? "http://localhost:3000" : `http://127.0.0.1:${apiPort}`;
  const target = `${origin}${pathname}`;
  if (mainWindow) {
    mainWindow.loadURL(target);
    mainWindow.show();
    mainWindow.focus();
  }
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(projectRoot, "public/store/hero.svg"));
  if (icon.isEmpty()) return;
  tray = new Tray(icon.resize({ width: 18, height: 18 }));
  tray.setToolTip("Friend’s Bakery");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Open storefront", click: () => openPath("/") },
    { label: "Open admin", click: () => openPath("/admin") },
    { label: "Find an order", click: () => openPath("/order-lookup") },
    { type: "separator" },
    { label: "Quit", click: () => { app.isQuiting = true; app.quit(); } },
  ]));
}

async function pollDesktopAlerts(env) {
  const origin = `http://127.0.0.1:${apiPort}`;
  try {
    const response = await fetch(`${origin}/api/internal/desktop-alerts`, {
      headers: { "x-desktop-secret": env.DESKTOP_ALERT_SECRET },
    });
    if (!response.ok) return;
    const { notifications = [] } = await response.json();
    for (const item of notifications) {
      if (shownNotificationIds.has(item.id)) continue;
      shownNotificationIds.add(item.id);
      if (!Notification.isSupported()) continue;
      const notice = new Notification({
        title: item.title || "Friend’s Bakery",
        body: item.body || "A store order needs attention.",
      });
      notice.on("click", () => openPath("/admin"));
      notice.show();
    }
  } catch {
    // The API may still be starting; try again on the next interval.
  }
}

app.whenReady().then(async () => {
  const env = desktopEnv();
  if (!isDev) {
    const distIndex = path.join(projectRoot, "client/dist/index.html");
    if (!fs.existsSync(distIndex)) {
      await dialog.showErrorBox("Build the storefront first", "Run npm run build, then start the desktop app again.");
      app.quit();
      return;
    }
  }
  startApi(env);
  const origin = `http://127.0.0.1:${apiPort}`;
  try {
    await waitForHealth(origin);
  } catch (error) {
    await dialog.showErrorBox("Friend’s Bakery could not start", error.message);
    app.quit();
    return;
  }
  const storeUrl = isDev ? "http://localhost:3000" : origin;
  createWindow(storeUrl);
  createTray();
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {
      label: "Friend’s Bakery",
      submenu: [
        { role: "about" },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    { label: "Edit", submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }] },
    { label: "View", submenu: [{ role: "reload" }, { role: "toggleDevTools" }, { type: "separator" }, { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }] },
    { label: "Store", submenu: [
      { label: "Storefront", click: () => openPath("/") },
      { label: "Admin", click: () => openPath("/admin") },
      { label: "Order lookup", click: () => openPath("/order-lookup") },
    ] },
  ]));
  setInterval(() => pollDesktopAlerts(env), 8_000);
  pollDesktopAlerts(env);
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (!mainWindow) {
    const storeUrl = isDev ? "http://localhost:3000" : `http://127.0.0.1:${apiPort}`;
    createWindow(storeUrl);
  }
});

app.on("before-quit", () => {
  app.isQuiting = true;
  if (apiProcess && apiProcess.exitCode === null) apiProcess.kill("SIGTERM");
});
