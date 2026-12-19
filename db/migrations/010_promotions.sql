-- Phase 11 promotions and gift cards

create table if not exists promotion_rules (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  status text not null default 'draft'
    check (status in ('draft', 'active', 'paused', 'archived')),
  discount_type text not null
    check (discount_type in ('percentage', 'fixed_minor')),
  discount_value bigint not null check (discount_value > 0),
  currency char(3),
  minimum_subtotal_minor bigint not null default 0 check (minimum_subtotal_minor >= 0),
  maximum_discount_minor bigint check (maximum_discount_minor >= 0),
  usage_limit_total integer check (usage_limit_total > 0),
  usage_limit_per_customer integer check (usage_limit_per_customer > 0),
  eligible_collection_slugs text[] not null default '{}',
  eligible_product_ids uuid[] not null default '{}',
  stackable boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists promotion_usages (
  id uuid primary key default gen_random_uuid(),
  promotion_id uuid not null references promotion_rules(id),
  customer_id uuid,
  cart_id uuid,
  order_id uuid,
  discount_minor bigint not null check (discount_minor >= 0),
  currency char(3) not null,
  created_at timestamptz not null default now()
);

create table if not exists gift_cards (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  original_minor bigint not null check (original_minor > 0),
  balance_minor bigint not null check (balance_minor >= 0),
  currency char(3) not null default 'INR',
  status text not null default 'issued'
    check (status in ('issued', 'partially_redeemed', 'redeemed', 'voided', 'expired')),
  expires_at timestamptz,
  issued_for_customer_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists gift_card_transactions (
  id uuid primary key default gen_random_uuid(),
  gift_card_id uuid not null references gift_cards(id),
  order_id uuid,
  transaction_type text not null
    check (transaction_type in ('issue', 'redeem', 'refund', 'void', 'expire')),
  amount_minor bigint not null,
  balance_after_minor bigint not null check (balance_after_minor >= 0),
  currency char(3) not null,
  idempotency_key text,
  created_at timestamptz not null default now(),
  unique(gift_card_id, idempotency_key)
);

create index if not exists idx_promotions_code_status
  on promotion_rules(code, status);
create index if not exists idx_promotion_usage_promotion
  on promotion_usages(promotion_id, created_at desc);
create index if not exists idx_gift_cards_status
  on gift_cards(status, expires_at);
