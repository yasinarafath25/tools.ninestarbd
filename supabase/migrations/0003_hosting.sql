-- Names for the assignment list. Hosted Supabase does not let service_role read auth.users directly.
create function public.staff_directory() returns table (id uuid, role text, name text)
language sql stable security definer set search_path = '' as $$
  select s.user_id, s.role, coalesce(nullif(p.display_name, ''), u.email::text)
  from public.staff_members s join auth.users u on u.id = s.user_id left join public.profiles p on p.user_id = s.user_id
  where s.active order by 3 $$;
revoke execute on function public.staff_directory() from public, anon, authenticated;
grant execute on function public.staff_directory() to service_role;
