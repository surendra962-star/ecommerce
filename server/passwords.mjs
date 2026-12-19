import argon2 from "argon2";
import bcrypt from "bcryptjs";
import { db, now } from "./database.mjs";

const argon2Options = {
  type: argon2.argon2id,
  memoryCost: 65_536,
  timeCost: 3,
  parallelism: 1,
};

export function hashPassword(password) {
  return argon2.hash(password, argon2Options);
}

export async function verifyAndUpgradePassword(userId, currentHash, password) {
  let valid = false;
  let legacyHash = false;
  if (currentHash.startsWith("$argon2id$")) {
    valid = await argon2.verify(currentHash, password);
  } else if (/^\$2[aby]\$/.test(currentHash)) {
    valid = await bcrypt.compare(password, currentHash);
    legacyHash = true;
  }
  if (valid && legacyHash) {
    const upgradedHash = await hashPassword(password);
    db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ? AND password_hash = ?")
      .run(upgradedHash, now(), userId, currentHash);
  }
  return valid;
}
