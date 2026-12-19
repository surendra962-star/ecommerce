-- Phase 8 customer accounts

create table if not exists customer_profiles (
  customer_id uuid primary key,
  full_name text not null,
  phone text,
  marketing_consent boolean not null default false,
  transactional_consent boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null,
  label text not null default 'Home',
  full_name text not null,
  phone text not null,
  address_line1 text not null,
  address_line2 text not null default '',
  city text not null,
  state text not null,
  postal_code text not null,
  country char(2) not null default 'IN',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_customer_default_address
  on customer_addresses(customer_id)
  where is_default;
create index if not exists idx_customer_addresses
  on customer_addresses(customer_id, created_at desc);
