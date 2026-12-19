-- Phase 12 managed content and SEO

create table if not exists content_entries (
  id uuid primary key default gen_random_uuid(),
  content_key text not null unique,
  content_type text not null
    check (content_type in ('homepage', 'navigation', 'story', 'faq', 'policy', 'announcement')),
  status text not null default 'draft'
    check (status in ('draft', 'published', 'archived')),
  title text not null,
  body jsonb not null default '{}'::jsonb,
  seo_title text,
  seo_description text,
  canonical_path text,
  noindex boolean not null default false,
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists redirects (
  id uuid primary key default gen_random_uuid(),
  source_path text not null unique,
  destination_path text not null,
  status_code integer not null
    check (status_code in (301, 302, 307, 308)),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists media_assets (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null unique,
  alt_text text,
  approved boolean not null default false,
  width integer check (width > 0),
  height integer check (height > 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_content_status
  on content_entries(status, content_type);
create index if not exists idx_redirect_active
  on redirects(source_path, active);
