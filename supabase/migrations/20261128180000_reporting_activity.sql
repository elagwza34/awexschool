begin;

create function public.reporting_activity(p_from date, p_until date, p_course uuid default null)
returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  result jsonb;
  caller_id uuid := auth.uid();
  executive boolean := liveschool_internal.has_active_role(caller_id, array['owner']);
  academic_admin boolean := liveschool_internal.has_active_role(caller_id, array['admin','manager']);
  teaching boolean := liveschool_internal.has_active_role(caller_id, array['teacher']);
  can_finance boolean := liveschool_internal.has_active_role(caller_id, array['owner','admin','manager']);
  can_service boolean := liveschool_internal.has_active_role(caller_id, array['customer_service']);
  can_manage boolean := liveschool_internal.has_active_role(caller_id, array['manager']);
  can_support boolean := liveschool_internal.has_active_role(caller_id, array['support']);
  start_time timestamptz := p_from::timestamp at time zone 'Africa/Cairo';
  end_time timestamptz := p_until::timestamp at time zone 'Africa/Cairo';
begin
  if not coalesce(liveschool_internal.messaging_active(caller_id, null), false) then
    raise insufficient_privilege using message = 'Active account required';
  end if;
  if p_from is null or p_until is null or not isfinite(p_from) or not isfinite(p_until)
     or p_until <= p_from or p_until - p_from > 93 then
    raise invalid_parameter_value using message = 'Reporting periods must span 1 to 93 days';
  end if;

  with managed_courses as materialized (
    select c.id from public.courses c
    where (p_course is null or c.id = p_course)
      and (executive or (academic_admin and exists (
        select 1 from academic.scopes s where s.course = c.id and s.actor = caller_id
          and liveschool_internal.has_active_role(caller_id, array[s.permission])
      )))
  ),
  visible_enrollments as materialized (
    select e.course_id, e.student_id, e.created_at
    from public.course_enrollments e
    join public.courses c on c.id = e.course_id
    where (p_course is null or e.course_id = p_course)
      and (exists (select 1 from managed_courses m where m.id = e.course_id)
        or (e.status = 'active' and c.status = 'published' and (
          (finance.student_scope(caller_id, e.student_id) and finance.access_allowed(e.student_id, e.course_id, null))
          or (teaching and (c.teacher_id = caller_id or exists (
            select 1 from public.group_members gm
            join public.learning_groups g on g.id = gm.group_id
            where gm.student_id = e.student_id and g.course_id = e.course_id
              and g.teacher_id = caller_id and g.active
          )))
        )))
  ),
  facts as (
    select p.created_at as happened, 'registered_accounts'::text as name, 1::numeric as value
    from public.profiles p
    where executive and p_course is null and p.created_at >= start_time and p.created_at < end_time
    union all
    select e.created_at, 'enrollments_created', 1 from visible_enrollments e
    where e.created_at >= start_time and e.created_at < end_time
    union all
    select l.completed_at, 'lessons_completed', 1
    from public.lesson_completions l
    join public.lessons lesson on lesson.id = l.lesson_id
    join public.course_units u on u.id = lesson.unit_id
    where l.completed_at >= start_time and l.completed_at < end_time
      and exists (select 1 from visible_enrollments e where e.course_id = u.course_id and e.student_id = l.student_id)
    union all
    select s.starts_at, 'sessions_' || s.status, 1
    from public.class_sessions s join public.learning_groups g on g.id = s.group_id
    where s.starts_at >= start_time and s.starts_at < end_time and (p_course is null or g.course_id = p_course)
      and (exists (select 1 from managed_courses m where m.id = g.course_id)
        or (teaching and s.teacher_id = caller_id and g.teacher_id = caller_id and g.active))
    union all
    select s.created_at, 'cases_' || s.status, 1
    from public.support_requests s
    where p_course is null and s.created_at >= start_time and s.created_at < end_time
      and (executive or (can_service and s.assigned_staff_id = caller_id)
        or (can_manage and s.escalated_manager_id = caller_id)
        or (can_support and s.assigned_staff_id = caller_id and s.service_category = 'technical'))
    union all
    select a.created_at, 'teacher_applications_' || a.status, 1 from public.teacher_applications a
    where executive and p_course is null and a.created_at >= start_time and a.created_at < end_time
    union all
    select p.posted_at, 'finance_' || p.kind, p.amount_minor
    from finance.postings p
    where can_finance and (p_course is null or p.course = p_course)
      and p.posted_at >= start_time and p.posted_at < end_time
      and (executive or finance.allowed(caller_id, p.course, 'report'))
  ), daily as (
    select (f.happened at time zone 'Africa/Cairo')::date as day, f.name as metric, sum(f.value)::text as amount
    from facts f group by 1, 2
  )
  select coalesce(jsonb_agg(to_jsonb(d) order by d.day desc, d.metric), '[]'::jsonb)
  into result from daily d;
  return result;
end;
$$;

revoke all on function public.reporting_activity(date, date, uuid) from public, anon, authenticated, service_role;
grant execute on function public.reporting_activity(date, date, uuid) to authenticated;

commit;
