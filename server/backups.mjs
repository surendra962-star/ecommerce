import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

export function backupSqliteDatabase(sourcePath, destinationPath) {
  const resolvedSource = path.resolve(sourcePath);
  const resolvedDestination = path.resolve(destinationPath);
  if (resolvedSource === resolvedDestination) {
    throw Object.assign(new Error("Backup path must be different from the live database."), { status: 400 });
  }
  fs.mkdirSync(path.dirname(resolvedDestination), { recursive: true });
  const source = new Database(resolvedSource, { fileMustExist: true, readonly: true });
  try {
    source.backup(resolvedDestination);
  } finally {
    source.close();
  }
  return {
    path: resolvedDestination,
    bytes: fs.statSync(resolvedDestination).size,
    createdAt: new Date().toISOString(),
  };
}

export function restoreSqliteDatabase(backupPath, livePath) {
  const resolvedBackup = path.resolve(backupPath);
  const resolvedLive = path.resolve(livePath);
  if (!fs.existsSync(resolvedBackup)) {
    throw Object.assign(new Error("Backup file was not found."), { status: 404 });
  }
  const probe = new Database(resolvedBackup, { fileMustExist: true, readonly: true });
  try {
    probe.prepare("SELECT 1").get();
  } finally {
    probe.close();
  }
  fs.mkdirSync(path.dirname(resolvedLive), { recursive: true });
  const staging = `${resolvedLive}.restore-tmp`;
  fs.copyFileSync(resolvedBackup, staging);
  fs.renameSync(staging, resolvedLive);
  for (const suffix of ["-wal", "-shm"]) {
    const sidecar = `${resolvedLive}${suffix}`;
    if (fs.existsSync(sidecar)) fs.unlinkSync(sidecar);
  }
  return { path: resolvedLive, restoredAt: new Date().toISOString() };
}

export function listBackups(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory)
    .filter((name) => name.endsWith(".sqlite"))
    .map((name) => {
      const filePath = path.join(directory, name);
      const stats = fs.statSync(filePath);
      return { name, path: filePath, bytes: stats.size, createdAt: stats.mtime.toISOString() };
    })
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}
