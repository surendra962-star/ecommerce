-- Foundation migration
-- Business tables are intentionally not defined until their modules are implemented.

create extension if not exists pgcrypto;

create table if not exists schema_migrations (
  version text primary key,
  applied_at timestamptz not null default now()
);

insert into schema_migrations (version)
values ('001_initial')
on conflict (version) do nothing;
