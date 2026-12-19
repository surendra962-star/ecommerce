-- Phase 7 payment provider state

create table if not exists payment_attempts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id),
  checkout_id uuid not null,
  provider text not null default 'razorpay',
  provider_order_id text,
  provider_payment_id text,
  amount_minor bigint not null check (amount_minor >= 0),
  currency char(3) not null default 'INR',
  status text not null
    check (status in (
      'not_configured',
      'pending',
      'authorized',
      'captured',
      'failed',
      'refunded',
      'cancelled'
    )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists payment_provider_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_event_id text not null,
  event_type text not null,
  payload jsonb not null,
  processed_at timestamptz,
  processing_error text,
  created_at timestamptz not null default now(),
  unique(provider, provider_event_id)
);

create table if not exists refund_records (
  id uuid primary key default gen_random_uuid(),
  payment_attempt_id uuid not null references payment_attempts(id),
  provider_refund_id text not null,
  amount_minor bigint not null check (amount_minor >= 0),
  currency char(3) not null,
  status text not null check (status in ('pending', 'processed', 'failed')),
  created_at timestamptz not null default now(),
  unique(provider_refund_id)
);

create index if not exists idx_payment_attempt_checkout
  on payment_attempts(checkout_id);
create index if not exists idx_payment_attempt_provider_order
  on payment_attempts(provider_order_id);
