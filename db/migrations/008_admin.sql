-- Phase 9 staff administration

create table if not exists staff_members (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid,
  email text not null unique,
  display_name text not null,
  role text not null
    check (role in ('owner', 'manager', 'fulfilment', 'support')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists admin_audit_events (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid,
  action text not null,
  resource_type text not null,
  resource_id text,
  before_state jsonb,
  after_state jsonb,
  reason text,
  ip_hash text,
  created_at timestamptz not null default now()
);

create table if not exists support_notes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id) on delete cascade,
  staff_id uuid,
  body text not null,
  internal_only boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists admin_confirmation_tokens (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid,
  action text not null,
  resource_type text not null,
  resource_id text,
  consumed_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_resource
  on admin_audit_events(resource_type, resource_id, created_at desc);
create index if not exists idx_support_order
  on support_notes(order_id, created_at desc);
