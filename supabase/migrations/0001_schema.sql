-- Core schema. All times are UTC. Payload JSON is validated by versioned Zod contracts before it is written.
do $$ begin
  if not exists (select from pg_roles where rolname = 'nst_worker') then create role nst_worker nologin; end if;
end $$;
grant usage on schema public to nst_worker;

create function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as
$$ begin new.updated_at := now(); return new; end $$;

create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  display_name text not null default '' check (length(display_name) <= 120),
  locale text not null default 'en' check (locale in ('en','bn','ar')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());

create table public.staff_members (
  user_id uuid primary key references auth.users on delete cascade,
  role text not null check (role in ('admin','support')),
  active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());

create function public.staff_role() returns text language sql stable security definer set search_path = '' as
$$ select role from public.staff_members where user_id = auth.uid() and active $$;

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users on delete cascade,
  anonymous_token_hash text,
  kind text not null check (kind in ('website_audit','competitor_audit','report_pdf','revision_pdf')),
  status text not null default 'queued' check (status in ('queued','running','succeeded','partial','failed','canceled')),
  input_json jsonb not null,
  progress_json jsonb not null default '{}',
  idempotency_scope text not null, idempotency_key text not null, payload_hash text not null,
  attempts int not null default 0 check (attempts between 0 and 10),
  heartbeat_at timestamptz, expires_at timestamptz,
  error_code text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), finished_at timestamptz,
  constraint jobs_one_principal check ((owner_id is null) <> (anonymous_token_hash is null)),
  unique (idempotency_scope, idempotency_key));
create index jobs_status_created on public.jobs (status, created_at);
create index jobs_owner on public.jobs (owner_id, created_at desc);

create table public.job_outbox (
  id bigint generated always as identity primary key,
  job_id uuid not null unique references public.jobs on delete cascade,
  dispatched_at timestamptz, not_before timestamptz not null default now(), attempts int not null default 0);
create index job_outbox_pending on public.job_outbox (id) where dispatched_at is null;

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.jobs on delete set null,
  owner_id uuid references auth.users on delete cascade,
  anonymous_token_hash text,
  previous_report_id uuid references public.reports on delete set null,
  kind text not null check (kind in ('website','business','estimate','competitor')),
  schema_version int not null, engine_version text not null,
  source_type text not null check (source_type in ('measured','self_reported','estimated','unavailable','demo')),
  status text not null check (status in ('succeeded','partial')),
  title text not null check (length(title) <= 300),
  input_json jsonb not null, result_json jsonb not null,
  created_at timestamptz not null default now(), expires_at timestamptz not null,
  constraint reports_one_principal check ((owner_id is null) <> (anonymous_token_hash is null)));
create unique index reports_job on public.reports (job_id) where job_id is not null;
create index reports_owner_time on public.reports (owner_id, created_at desc, id);
create index reports_expiry on public.reports (expires_at);

create table public.audit_metrics (
  id bigint generated always as identity primary key,
  report_id uuid not null references public.reports on delete cascade,
  metric_key text not null, value_json jsonb, unit text,
  source_type text not null check (source_type in ('measured','unavailable','demo')),
  evidence_json jsonb not null default '{}', measured_at timestamptz not null, unavailable_reason text,
  unique (report_id, metric_key),
  check ((value_json is null) = (unavailable_reason is not null)));

create table public.scan_cache (
  url_key text not null, profile text not null, engine_version text not null,
  result_json jsonb not null, measured_at timestamptz not null, expires_at timestamptz not null,
  primary key (url_key, profile, engine_version));

create table public.rule_sets (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('business_rules','proposal_template')),
  version text not null, config_json jsonb not null,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), published_at timestamptz,
  unique (kind, version));
create unique index rule_sets_one_published on public.rule_sets (kind) where status = 'published' and kind = 'business_rules';

create table public.rate_cards (
  id uuid primary key default gen_random_uuid(),
  version text not null unique, base_currency text not null check (base_currency in ('USD','BDT','IQD')),
  config_json jsonb not null,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  owner_approved_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), published_at timestamptz);
create unique index rate_cards_one_published on public.rate_cards ((true)) where status = 'published';

create table public.fx_rates (
  id uuid primary key default gen_random_uuid(),
  base text not null check (base in ('USD','BDT','IQD')), quote text not null check (quote in ('USD','BDT','IQD')),
  decimal_rate numeric(20,8) not null check (decimal_rate > 0),
  effective_at timestamptz not null, source_label text not null check (length(source_label) between 1 and 200),
  created_at timestamptz not null default now(), check (base <> quote));
create index fx_rates_lookup on public.fx_rates (base, quote, effective_at desc);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 120),
  company text not null default '' check (length(company) <= 160), email text check (length(email) <= 254),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (id, owner_id));
create index clients_owner on public.clients (owner_id, created_at desc);

create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  client_id uuid not null, title text not null check (length(title) between 1 and 200),
  status text not null default 'draft' check (status in ('draft','published','accepted')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (client_id, owner_id) references public.clients (id, owner_id) on delete no action);
create index proposals_owner on public.proposals (owner_id, updated_at desc);
create index proposals_client on public.proposals (client_id);

create table public.proposal_revisions (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.proposals on delete cascade,
  revision_no int not null check (revision_no > 0),
  state text not null default 'draft' check (state in ('draft','published')),
  content_json jsonb not null, currency text not null check (currency in ('USD','BDT','IQD')),
  total_minor bigint not null default 0 check (total_minor >= 0),
  lock_version int not null default 1,
  published_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (proposal_id, revision_no), check ((state = 'published') = (published_at is not null)));
create unique index proposal_one_draft on public.proposal_revisions (proposal_id) where state = 'draft';

create table public.proposal_imports (
  id uuid primary key default gen_random_uuid(),
  revision_id uuid not null references public.proposal_revisions on delete cascade,
  source_report_id uuid references public.reports on delete set null,
  snapshot_json jsonb not null, created_at timestamptz not null default now());
create index proposal_imports_revision on public.proposal_imports (revision_id);

create table public.share_links (
  id uuid primary key default gen_random_uuid(),
  revision_id uuid not null references public.proposal_revisions on delete cascade,
  token_hash text not null unique, expires_at timestamptz not null, revoked_at timestamptz,
  created_at timestamptz not null default now());
create index share_links_revision on public.share_links (revision_id);

create table public.acceptance_events (
  id uuid primary key default gen_random_uuid(),
  revision_id uuid not null references public.proposal_revisions on delete cascade,
  share_link_id uuid not null references public.share_links on delete cascade,
  name text not null check (length(name) between 1 and 120),
  accepted_at timestamptz not null default now(), consent_text_version text not null,
  unique (share_link_id, revision_id));

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references public.reports on delete set null,
  contact_name text not null check (length(contact_name) between 1 and 120),
  email text not null check (length(email) between 3 and 254),
  business text not null default '' check (length(business) <= 160),
  message text not null default '' check (length(message) <= 4000),
  consent_at timestamptz not null, consent_version text not null,
  status text not null default 'NEW' check (status in ('NEW','CONTACTED','QUALIFIED','WON','LOST')),
  assigned_to uuid references public.staff_members on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index leads_status_created on public.leads (status, created_at desc);

create table public.lead_notes (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads on delete cascade,
  author_id uuid references auth.users on delete set null,
  note text not null check (length(note) between 1 and 4000), created_at timestamptz not null default now());
create index lead_notes_lead on public.lead_notes (lead_id, created_at);

create table public.report_files (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references public.reports on delete cascade,
  revision_id uuid references public.proposal_revisions on delete cascade,
  locale text not null check (locale in ('en','bn','ar')),
  storage_path text not null unique, byte_size int not null, expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  check ((report_id is null) <> (revision_id is null)));
create index report_files_report on public.report_files (report_id);
create index report_files_revision on public.report_files (revision_id);

create table public.audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users on delete set null,
  action text not null, target_type text not null, target_id text,
  metadata_redacted jsonb not null default '{}', created_at timestamptz not null default now());
create index audit_events_time on public.audit_events (created_at desc);

create table public.idempotency_keys (
  scope text not null, key text not null, payload_hash text not null,
  resource_json jsonb, created_at timestamptz not null default now(), primary key (scope, key));

create table public.rate_limits (
  bucket text not null, window_start timestamptz not null, used int not null,
  expires_at timestamptz not null, primary key (bucket, window_start));

-- Returns whether `p_cost` units fit in the current fixed window, consuming them only when they do.
create function public.rate_limit_hit(p_bucket text, p_window int, p_limit int, p_cost int)
returns table (allowed boolean, reset_at timestamptz) language plpgsql set search_path = '' as $$
declare w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window) * p_window); ok boolean;
begin
  if p_cost > p_limit then return query select false, w + make_interval(secs => p_window); return; end if;
  insert into public.rate_limits as r (bucket, window_start, used, expires_at)
    values (p_bucket, w, p_cost, w + make_interval(secs => p_window))
  on conflict (bucket, window_start) do update set used = r.used + excluded.used
    where r.used + excluded.used <= p_limit
  returning true into ok;
  return query select coalesce(ok, false), w + make_interval(secs => p_window);
end $$;

-- Immutability
create function public.guard_report() returns trigger language plpgsql set search_path = '' as $$
begin
  if (to_jsonb(new) - array['owner_id','anonymous_token_hash','expires_at','job_id','previous_report_id'])
     is distinct from (to_jsonb(old) - array['owner_id','anonymous_token_hash','expires_at','job_id','previous_report_id'])
  then raise exception 'reports are immutable' using errcode = '23514'; end if;
  return new;
end $$;
create trigger reports_immutable before update on public.reports for each row execute function public.guard_report();

create function public.guard_published() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status = 'draft' then return new; end if;
  if old.status = 'published' and new.status = 'archived'
     and (to_jsonb(new) - array['status','updated_at']) = (to_jsonb(old) - array['status','updated_at']) then return new; end if;
  raise exception 'published configuration is immutable' using errcode = '23514';
end $$;
create trigger rule_sets_immutable before update on public.rule_sets for each row execute function public.guard_published();
create trigger rate_cards_immutable before update on public.rate_cards for each row execute function public.guard_published();

create function public.guard_revision() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.state = 'published' then raise exception 'published revisions are immutable' using errcode = '23514'; end if;
  return new;
end $$;
create trigger revisions_immutable before update on public.proposal_revisions for each row execute function public.guard_revision();

create function public.guard_no_update() returns trigger language plpgsql set search_path = '' as
$$ begin raise exception 'row is immutable' using errcode = '23514'; end $$;
create trigger acceptance_immutable before update on public.acceptance_events for each row execute function public.guard_no_update();
create trigger fx_immutable before update on public.fx_rates for each row execute function public.guard_no_update();

do $$ declare t text; begin
  foreach t in array array['profiles','staff_members','jobs','rule_sets','rate_cards','clients','proposals','proposal_revisions','leads'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', 'zz_touch_' || t, t);
  end loop; end $$;
