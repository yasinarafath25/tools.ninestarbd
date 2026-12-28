-- Deny by default: no table is reachable without both a grant and a policy.
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on public.%I from public, anon, authenticated, nst_worker', t.tablename);
    execute format('grant all on public.%I to service_role', t.tablename);
  end loop; end $$;
grant usage on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.staff_role() to authenticated;
grant execute on function public.rate_limit_hit(text,int,int,int) to service_role;

-- Owners
grant select, insert on public.profiles to authenticated;
grant update (display_name, locale) on public.profiles to authenticated;
create policy own_select on public.profiles for select to authenticated using (user_id = (select auth.uid()));
create policy own_insert on public.profiles for insert to authenticated with check (user_id = (select auth.uid()));
create policy own_update on public.profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select on public.staff_members to authenticated;
create policy own_or_admin on public.staff_members for select to authenticated
  using (user_id = (select auth.uid()) or (select public.staff_role()) = 'admin');

grant select (id, owner_id, kind, status, progress_json, attempts, error_code, created_at, updated_at, finished_at) on public.jobs to authenticated;
create policy own_select on public.jobs for select to authenticated using (owner_id = (select auth.uid()));

grant select (id, job_id, owner_id, previous_report_id, kind, schema_version, engine_version, source_type, status, title, input_json, result_json, created_at, expires_at), delete on public.reports to authenticated;
create policy own_select on public.reports for select to authenticated using (owner_id = (select auth.uid()));
create policy own_delete on public.reports for delete to authenticated using (owner_id = (select auth.uid()));

grant select on public.audit_metrics to authenticated;
create policy own_select on public.audit_metrics for select to authenticated
  using (exists (select 1 from public.reports r where r.id = report_id and r.owner_id = (select auth.uid())));

grant select, insert, delete on public.clients to authenticated;
grant update (name, company, email) on public.clients to authenticated;
create policy own_all on public.clients for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

grant select, insert, delete on public.proposals to authenticated;
grant update (title, client_id) on public.proposals to authenticated;
create policy own_all on public.proposals for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Totals, state and publication are server-only: owners have no column privilege on them.
grant select, delete on public.proposal_revisions to authenticated;
grant insert (id, proposal_id, revision_no, content_json, currency) on public.proposal_revisions to authenticated;
grant update (content_json, currency, lock_version) on public.proposal_revisions to authenticated;
create policy own_select on public.proposal_revisions for select to authenticated
  using (exists (select 1 from public.proposals p where p.id = proposal_id and p.owner_id = (select auth.uid())));
create policy own_draft_insert on public.proposal_revisions for insert to authenticated
  with check (state = 'draft' and exists (select 1 from public.proposals p where p.id = proposal_id and p.owner_id = (select auth.uid())));
create policy own_draft_update on public.proposal_revisions for update to authenticated
  using (state = 'draft' and exists (select 1 from public.proposals p where p.id = proposal_id and p.owner_id = (select auth.uid()))) with check (state = 'draft');
create policy own_draft_delete on public.proposal_revisions for delete to authenticated
  using (state = 'draft' and exists (select 1 from public.proposals p where p.id = proposal_id and p.owner_id = (select auth.uid())));

grant select on public.proposal_imports to authenticated;
create policy own_select on public.proposal_imports for select to authenticated
  using (exists (select 1 from public.proposal_revisions v where v.id = revision_id));
grant select (id, revision_id, expires_at, revoked_at, created_at) on public.share_links to authenticated;
create policy own_select on public.share_links for select to authenticated
  using (exists (select 1 from public.proposal_revisions v where v.id = revision_id));
grant select on public.acceptance_events to authenticated;
create policy own_select on public.acceptance_events for select to authenticated
  using (exists (select 1 from public.proposal_revisions v where v.id = revision_id));
grant select (id, report_id, revision_id, locale, byte_size, expires_at, created_at) on public.report_files to authenticated;
create policy own_select on public.report_files for select to authenticated
  using (exists (select 1 from public.reports r where r.id = report_id) or exists (select 1 from public.proposal_revisions v where v.id = revision_id));

-- Configuration: everyone signed in reads what is published, admins manage it.
grant select, insert, update, delete on public.rule_sets, public.rate_cards to authenticated;
grant select, insert on public.fx_rates to authenticated;
create policy read_published on public.rule_sets for select to authenticated using (status = 'published' or (select public.staff_role()) = 'admin');
create policy admin_insert on public.rule_sets for insert to authenticated with check ((select public.staff_role()) = 'admin');
create policy admin_update on public.rule_sets for update to authenticated using ((select public.staff_role()) = 'admin') with check ((select public.staff_role()) = 'admin');
create policy admin_delete on public.rule_sets for delete to authenticated using ((select public.staff_role()) = 'admin' and status = 'draft');
create policy read_published on public.rate_cards for select to authenticated using (status = 'published' or (select public.staff_role()) = 'admin');
create policy admin_insert on public.rate_cards for insert to authenticated with check ((select public.staff_role()) = 'admin');
create policy admin_update on public.rate_cards for update to authenticated using ((select public.staff_role()) = 'admin') with check ((select public.staff_role()) = 'admin');
create policy admin_delete on public.rate_cards for delete to authenticated using ((select public.staff_role()) = 'admin' and status = 'draft');
create policy read_all on public.fx_rates for select to authenticated using (true);
create policy admin_insert on public.fx_rates for insert to authenticated with check ((select public.staff_role()) = 'admin');

-- Leads: admins see all; support sees unassigned leads and their own.
grant select on public.leads, public.lead_notes to authenticated;
grant update (status, assigned_to) on public.leads to authenticated;
grant insert (lead_id, author_id, note) on public.lead_notes to authenticated;
create policy staff_select on public.leads for select to authenticated
  using ((select public.staff_role()) = 'admin' or ((select public.staff_role()) = 'support' and (assigned_to is null or assigned_to = (select auth.uid()))));
create policy staff_update on public.leads for update to authenticated
  using ((select public.staff_role()) = 'admin' or ((select public.staff_role()) = 'support' and (assigned_to is null or assigned_to = (select auth.uid()))))
  with check ((select public.staff_role()) = 'admin' or ((select public.staff_role()) = 'support' and (assigned_to is null or assigned_to = (select auth.uid()))));
create policy staff_select on public.lead_notes for select to authenticated using (exists (select 1 from public.leads l where l.id = lead_id));
create policy staff_insert on public.lead_notes for insert to authenticated
  with check (author_id = (select auth.uid()) and exists (select 1 from public.leads l where l.id = lead_id));
grant select on public.audit_events to authenticated;
create policy admin_select on public.audit_events for select to authenticated using ((select public.staff_role()) = 'admin');

-- Worker: a dedicated identity limited to job processing. It cannot read users, leads, clients or share links.
grant select, update on public.jobs, public.job_outbox to nst_worker;
grant select, insert on public.reports, public.audit_metrics, public.report_files to nst_worker;
grant select, insert, update, delete on public.scan_cache to nst_worker;
grant select on public.proposal_revisions, public.proposals to nst_worker;
grant select (id, name, company) on public.clients to nst_worker;
grant usage on all sequences in schema public to nst_worker;
do $$ declare t text; begin
  foreach t in array array['jobs','job_outbox','reports','audit_metrics','report_files','scan_cache','proposal_revisions','proposals','clients'] loop
    execute format('create policy worker_access on public.%I for all to nst_worker using (true) with check (true)', t);
  end loop; end $$;

-- Retention. Runs with owner rights because the worker itself may not delete reports or leads.
-- Returns the storage paths whose rows are gone so the worker can remove the objects.
create function public.run_retention(p_lead_days int, p_log_days int) returns setof text
language plpgsql security definer set search_path = '' as $$
begin
  return query
    with doomed as (
      select f.id, f.storage_path from public.report_files f left join public.reports r on r.id = f.report_id
      where f.expires_at < now() or r.expires_at < now()),
    gone as (delete from public.report_files f using doomed d where f.id = d.id returning d.storage_path)
    select storage_path from gone;
  delete from public.reports where expires_at < now();
  delete from public.jobs where expires_at < now() and status not in ('queued','running');
  delete from public.scan_cache where expires_at < now();
  delete from public.leads where updated_at < now() - make_interval(days => p_lead_days);
  delete from public.audit_events where created_at < now() - make_interval(days => p_log_days);
  delete from public.rate_limits where expires_at < now();
  delete from public.idempotency_keys where created_at < now() - interval '24 hours';
end $$;
revoke execute on function public.run_retention(int,int) from public, anon, authenticated;
grant execute on function public.run_retention(int,int) to nst_worker, service_role;
-- Lets the storage sweep find objects whose row disappeared through a cascade.
create function public.storage_path_exists(p text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.report_files where storage_path = p) $$;
revoke execute on function public.storage_path_exists(text) from public, anon, authenticated;
grant execute on function public.storage_path_exists(text) to nst_worker, service_role;
