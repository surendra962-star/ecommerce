-- Phase 15 wishlist and saved products

create table if not exists wishlists (
  id uuid primary key default gen_random_uuid(),
  opaque_token uuid not null unique default gen_random_uuid(),
  customer_id uuid,
  expires_at timestamptz not null default (now() + interval '180 days'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists wishlist_items (
  wishlist_id uuid not null references wishlists(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (wishlist_id, product_id)
);

create index if not exists idx_wishlist_customer
  on wishlists(customer_id);
