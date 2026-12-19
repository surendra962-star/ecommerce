-- Phase 6 checkout snapshots and stock reservations

create table if not exists stock_reservations (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references product_variants(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  cart_id uuid references carts(id) on delete cascade,
  checkout_id uuid,
  expires_at timestamptz not null,
  released_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  public_order_number text not null unique,
  checkout_id uuid not null unique,
  cart_id uuid references carts(id),
  customer_id uuid,
  status text not null default 'checkout_snapshot'
    check (status in (
      'checkout_snapshot',
      'awaiting_payment',
      'paid',
      'cancelled',
      'refunded',
      'fulfilled'
    )),
  currency char(3) not null default 'INR',
  subtotal_minor bigint not null check (subtotal_minor >= 0),
  shipping_minor bigint not null check (shipping_minor >= 0),
  tax_minor bigint not null check (tax_minor >= 0),
  total_minor bigint not null check (total_minor >= 0),
  delivery_snapshot jsonb not null,
  item_snapshot jsonb not null,
  shipping_status text not null default 'rules_pending',
  tax_status text not null default 'rules_pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists order_items (
  order_id uuid not null references orders(id) on delete cascade,
  variant_id uuid not null references product_variants(id) on delete restrict,
  sku_snapshot text not null,
  name_snapshot text not null,
  unit_price_minor bigint not null check (unit_price_minor >= 0),
  currency char(3) not null,
  quantity integer not null check (quantity > 0),
  line_total_minor bigint not null check (line_total_minor >= 0),
  primary key (order_id, variant_id)
);

create index if not exists idx_reservations_variant_expiry
  on stock_reservations(variant_id, expires_at);
create index if not exists idx_reservations_checkout
  on stock_reservations(checkout_id);
create index if not exists idx_orders_status
  on orders(status);
