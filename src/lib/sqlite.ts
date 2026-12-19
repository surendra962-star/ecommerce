import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";

declare global {
  var __commonGoodsDatabase: Database.Database | undefined;
}

export function getDatabase(): Database.Database {
  if (globalThis.__commonGoodsDatabase) return globalThis.__commonGoodsDatabase;

  const directory = path.join(process.cwd(), "data");
  fs.mkdirSync(directory, { recursive: true });
  const database = new Database(path.join(directory, "common-goods.sqlite"));
  database.pragma("journal_mode = WAL");
  database.pragma("foreign_keys = ON");
  database.exec(`
    create table if not exists users (
      id text primary key,
      email text not null unique,
      password_hash text not null,
      password_salt text not null,
      full_name text not null default '',
      created_at text not null,
      updated_at text not null
    );

    create table if not exists sessions (
      id text primary key,
      user_id text not null references users(id) on delete cascade,
      expires_at text not null,
      created_at text not null
    );

    create table if not exists staff_members (
      id text primary key,
      user_id text not null unique references users(id) on delete cascade,
      role text not null check (role in ('owner', 'manager', 'fulfilment', 'support')),
      active integer not null default 1,
      created_at text not null,
      updated_at text not null
    );

    create table if not exists auth_audit_events (
      id text primary key,
      user_id text,
      email text not null,
      event text not null,
      ip_hash text,
      created_at text not null
    );

    create table if not exists customer_profiles (
      user_id text primary key references users(id) on delete cascade,
      full_name text not null,
      phone text,
      marketing_consent integer not null default 0,
      transactional_consent integer not null default 1,
      updated_at text not null
    );

    create table if not exists customer_addresses (
      id text primary key,
      user_id text not null references users(id) on delete cascade,
      label text not null,
      full_name text not null,
      phone text not null,
      address_line1 text not null,
      address_line2 text not null default '',
      city text not null,
      state text not null,
      postal_code text not null,
      country text not null default 'IN',
      is_default integer not null default 0,
      created_at text not null,
      updated_at text not null
    );

    create index if not exists idx_sessions_user on sessions(user_id);
    create index if not exists idx_sessions_expiry on sessions(expires_at);
    create index if not exists idx_addresses_user on customer_addresses(user_id);
  `);

  globalThis.__commonGoodsDatabase = database;
  return database;
}
