import { randomBytes } from "node:crypto";
import { getDatabase } from "../src/lib/sqlite";
import { createUser } from "../src/modules/customers/local-auth-store";

const [email, password, role = "owner"] = process.argv.slice(2);
const validRoles = new Set(["owner", "manager", "fulfilment", "support"]);

if (!email || !password || !validRoles.has(role)) {
  console.error("Usage: npm run staff:create -- <email> <password> <owner|manager|fulfilment|support>");
  process.exit(1);
}

const created = createUser(email, password);
let user: { id: string; email: string; fullName: string } | null =
  created.ok ? created.user : null;
if (!user) {
  const existing = getDatabase()
    .prepare("select id, email, full_name as fullName from users where email = ?")
    .get(email.trim().toLowerCase()) as { id: string; email: string; fullName: string } | undefined;
  if (!existing) {
    console.error("Could not create or find the staff account.");
    process.exit(1);
  }
  user = existing;
}

const database = getDatabase();
const timestamp = new Date().toISOString();
database.prepare(`
  insert into staff_members (id, user_id, role, active, created_at, updated_at)
  values (?, ?, ?, 1, ?, ?)
  on conflict(user_id) do update set
    role = excluded.role,
    active = 1,
    updated_at = excluded.updated_at
`).run(randomBytes(16).toString("hex"), user.id, role, timestamp, timestamp);

console.log(`Staff account ready: ${email.trim().toLowerCase()} (${role})`);
