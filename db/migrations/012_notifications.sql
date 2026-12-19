-- Phase 13 transactional notifications

create table if not exists notification_templates (
  id uuid primary key default gen_random_uuid(),
  template_key text not null unique,
  channel text not null check (channel in ('email', 'sms', 'whatsapp')),
  category text not null
    check (category in ('transactional', 'marketing')),
  subject text,
  body text not null,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists notification_jobs (
  id uuid primary key default gen_random_uuid(),
  template_key text not null,
  channel text not null check (channel in ('email', 'sms', 'whatsapp')),
  category text not null check (category in ('transactional', 'marketing')),
  recipient_masked text not null,
  payload jsonb not null default '{}'::jsonb,
  idempotency_key text not null,
  status text not null default 'queued'
    check (status in ('queued', 'sending', 'sent', 'failed', 'cancelled', 'dead_letter')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  max_attempts integer not null default 5 check (max_attempts > 0),
  available_at timestamptz not null default now(),
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(channel, idempotency_key)
);

create table if not exists notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references notification_jobs(id) on delete cascade,
  provider text,
  provider_message_id text,
  status text not null
    check (status in ('accepted', 'delivered', 'bounced', 'failed', 'complained')),
  response jsonb,
  created_at timestamptz not null default now(),
  unique(provider, provider_message_id)
);

create table if not exists marketing_consent (
  customer_id uuid primary key,
  consent boolean not null,
  source text not null,
  recorded_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index if not exists idx_notification_jobs_ready
  on notification_jobs(status, available_at);
