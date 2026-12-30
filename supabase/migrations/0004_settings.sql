-- Settings an admin changes while the site runs. They take precedence over environment variables.
-- `secret` holds text encrypted by the app (AES-256-GCM); the database never sees the plain value.
create table public.app_settings (
  key text primary key check (key in ('general', 'pagespeed')),
  value_json jsonb not null default '{}', secret text,
  updated_at timestamptz not null default now());
alter table public.app_settings enable row level security;
revoke all on public.app_settings from public, anon, authenticated;
grant all on public.app_settings to service_role;
grant select on public.app_settings to nst_worker;
create policy worker_read on public.app_settings for select to nst_worker using (true);
create trigger zz_touch_app_settings before update on public.app_settings for each row execute function public.touch_updated_at();
