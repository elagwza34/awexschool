begin;

create function public.reporting_activity(p_from date, p_until date, p_course uuid default null, p_group uuid default null)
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
      and (p_group is null or exists (
        select 1 from public.group_members gm join public.learning_groups g on g.id = gm.group_id
        where gm.group_id = p_group and gm.student_id = e.student_id and g.course_id = e.course_id
      ))
      and (exists (select 1 from managed_courses m where m.id = e.course_id)
        or (e.status = 'active' and c.status = 'published' and (
          (finance.student_scope(caller_id, e.student_id) and finance.access_allowed(e.student_id, e.course_id, null))
          or (teaching and (c.teacher_id = caller_id or exists (
            select 1 from public.group_members gm
            join public.learning_groups g on g.id = gm.group_id
            where gm.student_id = e.student_id and g.course_id = e.course_id
              and g.teacher_id = caller_id and g.active
              and (p_group is null or g.id = p_group)
          )))
        )))
  ),
  period_sessions as materialized (
    select s.id, s.group_id, s.teacher_id, s.starts_at, s.status, g.course_id,
      exists (select 1 from managed_courses m where m.id = g.course_id)
        or (teaching and s.teacher_id = caller_id and g.teacher_id = caller_id and g.active) as staff_visible
    from public.class_sessions s join public.learning_groups g on g.id = s.group_id
    where s.starts_at >= start_time and s.starts_at < end_time
      and (p_course is null or g.course_id = p_course)
      and (p_group is null or s.group_id = p_group)
  ),
  visible_postings as materialized (
    select p.posted_at, p.kind, p.amount_minor
    from finance.postings p
    where can_finance and (p_course is null or p.course = p_course)
      and (p_group is null or p.group_id = p_group)
      and p.posted_at >= start_time and p.posted_at < end_time
      and (executive or finance.allowed(caller_id, p.course, 'report'))
  ),
  visible_cases as materialized (
    select s.id, s.created_at, s.status
    from public.support_requests s
    where p_course is null and p_group is null and s.created_at >= start_time and s.created_at < end_time
      and (executive or (can_service and s.assigned_staff_id = caller_id
          and s.service_category in ('general','registration','enrollment','complaint'))
        or (can_manage and s.escalated_manager_id = caller_id)
        or (can_support and s.assigned_staff_id = caller_id and s.service_category = 'technical'))
  ),
  case_milestones as (
    select s.created_at,
      min(a.created_at) filter (where a.event_type = 'reply') as first_reply_at,
      min(a.created_at) filter (where a.event_type = 'status' and a.status = 'resolved') as first_resolution_at
    from visible_cases s
    join public.support_request_activity a on a.request_id = s.id and a.created_at >= s.created_at
      and a.created_at < end_time
    group by s.id, s.created_at
  ),
  facts as (
    select p.created_at as happened, 'registered_accounts'::text as name, 1::numeric as value
    from public.profiles p
    where executive and p_course is null and p_group is null and p.created_at >= start_time and p.created_at < end_time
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
    from period_sessions s where s.staff_visible
    union all
    select s.starts_at, 'attendance_' || coalesce(a.status, 'unmarked'), 1
    from period_sessions s
    join public.session_roster_entries r on r.session_id = s.id
    left join public.session_attendance a on a.session_id = r.session_id and a.student_id = r.student_id
    where s.status = 'completed' and (s.staff_visible or (
      finance.student_scope(caller_id, r.student_id)
      and exists (select 1 from visible_enrollments e where e.course_id = s.course_id and e.student_id = r.student_id)
      and finance.access_allowed(r.student_id, s.course_id, s.group_id)
    ))
    union all
    select s.created_at, 'cases_' || s.status, 1 from visible_cases s
    union all
    select m.created_at, metric.name, metric.value
    from case_milestones m cross join lateral (values
      ('cases_first_reply_count', case when m.first_reply_at is not null then 1 end),
      ('cases_first_reply_seconds', floor(extract(epoch from (m.first_reply_at - m.created_at)))),
      ('cases_first_resolution_count', case when m.first_resolution_at is not null then 1 end),
      ('cases_first_resolution_seconds', floor(extract(epoch from (m.first_resolution_at - m.created_at))))
    ) as metric(name, value)
    where metric.value is not null
    union all
    select a.created_at, 'teacher_applications_' || a.status, 1 from public.teacher_applications a
    where executive and p_course is null and p_group is null and a.created_at >= start_time and a.created_at < end_time
    union all
    select p.posted_at, 'finance_' || p.kind, p.amount_minor from visible_postings p
    union all
    select p.posted_at, 'finance_net_collections', p.amount_minor from visible_postings p
    where p.kind in ('collection', 'refund')
  ), daily as (
    select (f.happened at time zone 'Africa/Cairo')::date as day, f.name as metric, sum(f.value)::text as amount
    from facts f group by 1, 2
  )
  select coalesce(jsonb_agg(to_jsonb(d) order by d.day desc, d.metric), '[]'::jsonb)
  into result from daily d;
  return result;
end;
$$;

revoke all on function public.reporting_activity(date, date, uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.reporting_activity(date, date, uuid, uuid) to authenticated;

commit;
