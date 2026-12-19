-- Phase 5 carts

create table if not exists carts (
  id uuid primary key default gen_random_uuid(),
  opaque_token uuid not null unique default gen_random_uuid(),
  customer_id uuid,
  expires_at timestamptz not null default (now() + interval '30 days'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists cart_items (
  cart_id uuid not null references carts(id) on delete cascade,
  variant_id uuid not null references product_variants(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  price_minor_snapshot bigint not null check (price_minor_snapshot >= 0),
  currency_snapshot char(3) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (cart_id, variant_id)
);

create index if not exists idx_carts_customer on carts(customer_id);
create index if not exists idx_carts_expiry on carts(expires_at);
