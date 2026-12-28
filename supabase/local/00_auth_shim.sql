-- LOCAL ONLY. Reproduces the parts of Supabase that the migrations rely on.
-- Never run against a Supabase project: it already provides these objects.
do $$ begin
  if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin noinherit; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin noinherit; end if;
  if not exists (select from pg_roles where rolname = 'service_role') then create role service_role nologin noinherit bypassrls; end if;
  if not exists (select from pg_roles where rolname = 'nst_web') then create role nst_web login noinherit password 'local-only'; end if;
  if not exists (select from pg_roles where rolname = 'nst_worker') then create role nst_worker login password 'local-only'; end if;
end $$;
grant anon, authenticated, service_role to nst_web;
create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  encrypted_password text not null,
  created_at timestamptz not null default now()
);
create table if not exists auth.local_sessions (
  token_hash text primary key,
  user_id uuid not null references auth.users on delete cascade,
  expires_at timestamptz not null
);
create or replace function auth.uid() returns uuid language sql stable as
$$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant select, insert, update, delete on auth.users, auth.local_sessions to service_role;
grant usage on schema public to anon, authenticated, service_role, nst_worker;
