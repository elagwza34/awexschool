begin;
set local lock_timeout = '2s';
set local statement_timeout = '8s';
create function public.student_my_groups_v2()
returns table (group_id uuid, group_name text, course_id uuid, course_title text, enrolled_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select g.id, g.name::text, g.course_id, c.title::text, m.enrolled_at
  from public.group_members m
  join public.learning_groups g on g.id = m.group_id and g.active
  join public.courses c on c.id = g.course_id and c.status = 'published'
  where m.student_id = (select auth.uid())
    and m.enrolled_at <= statement_timestamp()
    and liveschool_internal.has_active_role((select auth.uid()), array['student'])
    and exists (
      select 1 from public.course_enrollments e
      where e.course_id = g.course_id and e.student_id = m.student_id and e.status = 'active'
    )
    and public.finance_learning_access(g.course_id)
  order by m.enrolled_at desc, g.id;
$$;
revoke all on function public.student_my_groups_v2() from public, anon, authenticated, service_role;
grant execute on function public.student_my_groups_v2() to authenticated;
commit;
