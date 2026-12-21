begin;
set local lock_timeout='3s';
create function public.guardian_day_summary(p_student uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  with eligible as (
    select 1 where auth.uid()<>p_student and
      liveschool_internal.messaging_active(auth.uid(),array['parent'])
      and liveschool_internal.family_scope(auth.uid(),p_student)
  ), lessons as (
    select s.id,s.title,s.starts_at,s.ends_at,s.status
    from eligible join public.group_members m on m.student_id=p_student
    join public.learning_groups g on g.id=m.group_id and g.active
    join public.class_sessions s on s.group_id=g.id and s.starts_at>=m.enrolled_at
    where s.status in ('scheduled','completed') and finance.access_allowed(p_student,g.course_id,g.id)
  ), counts as (
    select count(*) filter(where a.status in ('present','late')) attended,
      count(*) filter(where a.status in ('present','late','absent')) resolved
    from lessons s join public.session_attendance a on a.session_id=s.id and a.student_id=p_student
    where s.status='completed' and a.teacher_reviewed_at is not null
  )
  select jsonb_build_object(
    'active',(select count(distinct course_id) from public.course_enrollments
              where student_id=p_student and status='active'),
    'today',(select count(*) from lessons where (starts_at at time zone 'Africa/Cairo')::date=(now() at time zone 'Africa/Cairo')::date),
    'next',(select jsonb_build_object('title',title,'starts_at',starts_at) from lessons
            where status='scheduled' and ends_at>now() order by starts_at,id limit 1),
    'rate',round(100.0*attended/nullif(resolved,0))
  ) from eligible cross join counts
$$;
revoke all on function public.guardian_day_summary(uuid) from public,anon,authenticated,service_role;
grant execute on function public.guardian_day_summary(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
