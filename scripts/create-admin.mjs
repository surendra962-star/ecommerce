import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();
import { db, newId, now, userFromRow } from "../server/database.mjs";
import { hashPassword } from "../server/passwords.mjs";

const [rawEmail, password, ...nameParts] = process.argv.slice(2);
const email = rawEmail?.trim().toLowerCase();
const name = nameParts.join(" ").trim();

if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length < 12) {
  console.error("Usage: npm run admin:create -- <email> <password-at-least-12-characters> [name]");
  process.exit(1);
}
const passwordHash = await hashPassword(password);
const existing = db.prepare("SELECT id, name FROM users WHERE email = ?").get(email);
const timestamp = now();
if (existing) {
  db.transaction(() => {
    db.prepare(`
      UPDATE users SET password_hash = ?, role = 'admin', is_super_admin = 1, is_active = 1,
        auth_version = auth_version + 1, name = ?, updated_at = ? WHERE id = ?
    `).run(passwordHash, name || existing.name, timestamp, existing.id);
    db.prepare("DELETE FROM admin_password_resets WHERE user_id = ?").run(existing.id);
  })();
} else {
  db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, is_super_admin, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'admin', 1, ?, ?)
  `).run(newId(), name, email, passwordHash, timestamp, timestamp);
}
const user = userFromRow(db.prepare("SELECT * FROM users WHERE email = ?").get(email));
console.log(`Admin account ready for ${user.email}.`);
