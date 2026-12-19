begin;
set local lock_timeout = '3s';
set local statement_timeout = '10s';

-- Project catalog identifiers only. Match both teacher_profiles SELECT policies.
create function public.directory_teacher_grades()
returns table(user_id uuid, grade_ids text[])
language sql stable security definer set search_path = ''
as $$
  select t.user_id, array(
    select g.id from public.grades g
    where jsonb_typeof(t.onboarding_details -> 'grades') = 'array'
      and (t.onboarding_details -> 'grades') ? g.id
    order by g.id
  )
  from public.teacher_profiles t
  where liveschool_internal.is_active_teacher(t.user_id)
    and (current_setting('role') = 'anon'
      or (current_setting('role') = 'authenticated' and liveschool_internal.active_request_account()))
$$;
revoke all on function public.directory_teacher_grades() from public, anon, authenticated, service_role;
grant execute on function public.directory_teacher_grades() to anon, authenticated;
notify pgrst, 'reload schema';
commit;
