-- Phase 10 inventory and fulfilment

create table if not exists stock_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references product_variants(id) on delete restrict,
  movement_type text not null
    check (movement_type in (
      'opening',
      'receipt',
      'adjustment',
      'reservation',
      'reservation_release',
      'commit',
      'return',
      'restock',
      'damage',
      'shrinkage'
    )),
  quantity_delta integer not null,
  balance_after integer not null check (balance_after >= 0),
  order_id uuid references orders(id),
  reason text,
  staff_id uuid,
  idempotency_key text,
  created_at timestamptz not null default now(),
  unique(variant_id, idempotency_key)
);

create table if not exists fulfilment_shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  status text not null default 'pending'
    check (status in (
      'pending',
      'label_created',
      'packed',
      'shipped',
      'delivered',
      'cancelled',
      'returned'
    )),
  courier text,
  tracking_number text,
  tracking_url text,
  packed_at timestamptz,
  shipped_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists return_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  status text not null default 'requested'
    check (status in (
      'requested',
      'approved',
      'received',
      'inspected',
      'restocked',
      'rejected',
      'cancelled'
    )),
  reason text not null,
  refund_minor bigint check (refund_minor >= 0),
  received_at timestamptz,
  inspected_at timestamptz,
  restocked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists fulfilment_exceptions (
  id uuid primary key default gen_random_uuid(),
  exception_type text not null
    check (exception_type in (
      'stuck_reservation',
      'failed_refund',
      'payment_mismatch',
      'shipment_stuck',
      'stock_discrepancy'
    )),
  severity text not null default 'medium'
    check (severity in ('low', 'medium', 'high', 'critical')),
  resource_type text,
  resource_id text,
  status text not null default 'open'
    check (status in ('open', 'investigating', 'resolved', 'dismissed')),
  details jsonb not null default '{}'::jsonb,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_stock_variant_created
  on stock_movements(variant_id, created_at desc);
create index if not exists idx_fulfilment_order
  on fulfilment_shipments(order_id, created_at desc);
create index if not exists idx_exceptions_open
  on fulfilment_exceptions(status, severity, created_at desc);
