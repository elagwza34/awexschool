begin;

-- Preserve the existing public signature and non-session metrics.
create or replace function public.reporting_activity(p_from date, p_until date, p_course uuid default null, p_group uuid default null,
  p_grade text default null, p_subject text default null, p_teacher uuid default null, p_stage text default null)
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

  with selected_courses as materialized (
    select c.id, c.status, c.teacher_id
    from public.courses c
    where (p_course is null or c.id = p_course)
      and (p_grade is null or c.grade_id = p_grade)
      and (p_subject is null or c.subject_id = p_subject)
      and (p_stage is null or exists (
        select 1 from public.grades grade where grade.id = c.grade_id and grade.stage_id = p_stage
      ))
      and (p_teacher is null or c.teacher_id = p_teacher or exists (
        select 1 from public.learning_groups g where g.course_id = c.id and g.active
          and g.teacher_id = p_teacher and (p_group is null or p_group = g.id)
      ))
  ),
  managed_courses as materialized (
    select c.id from selected_courses c
    where (executive or (academic_admin and exists (
        select 1 from academic.scopes s where s.course = c.id and s.actor = caller_id
          and liveschool_internal.has_active_role(caller_id, array[s.permission])
      )))
  ),
  visible_enrollments as materialized (
    select e.course_id, e.student_id, e.created_at, e.status
    from public.course_enrollments e
    join selected_courses c on c.id = e.course_id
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
    select s.id, s.group_id, s.teacher_id, s.starts_at, s.status, g.course_id, false as remedial,
      exists (select 1 from managed_courses m where m.id = g.course_id)
        or (teaching and s.teacher_id = caller_id and g.teacher_id = caller_id and g.active) as staff_visible
    from public.class_sessions s join public.learning_groups g on g.id = s.group_id
    where s.starts_at >= start_time and s.starts_at < end_time
      and (p_course is null or g.course_id = p_course)
      and (p_group is null or s.group_id = p_group)
      and (p_teacher is null or s.teacher_id = p_teacher)
      and exists (select 1 from selected_courses c where c.id = g.course_id)
    union all
    select s.id, s.group_id, s.teacher_id, s.starts_at, s.status, null::uuid, true,
      (executive or (academic_admin and liveschool_internal.remedial_allowed('view'))
        or (teaching and s.teacher_id = caller_id
          and liveschool_internal.can_access_attendance_session(s.id))) as staff_visible
    from public.class_sessions s
    join public.remedial_classes c on c.id = s.remedial_class_id
    join public.grades grade on grade.id = c.grade_id
    where s.starts_at >= start_time and s.starts_at < end_time
      and p_course is null and p_group is null
      and (p_grade is null or c.grade_id = p_grade)
      and (p_subject is null or c.subject_id = p_subject)
      and (p_stage is null or grade.stage_id = p_stage)
      and (p_teacher is null or s.teacher_id = p_teacher)
  ),
  visible_postings as materialized (
    select p.posted_at, p.kind, p.amount_minor
    from finance.postings p
    where can_finance and ((p.course is null and p_course is null and p_grade is null and p_subject is null
        and p_stage is null and p_teacher is null)
      or exists (select 1 from selected_courses c where c.id = p.course))
      and (p_group is null or p.group_id = p_group)
      and p.posted_at >= start_time and p.posted_at < end_time
      and (executive or finance.allowed(caller_id, p.course, 'report'))
  ),
  visible_cases as materialized (
    select s.id, s.created_at, s.status
    from public.support_requests s
    where p_course is null and p_group is null and p_grade is null and p_subject is null and p_teacher is null and p_stage is null and s.created_at >= start_time and s.created_at < end_time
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
  scoped_orders as materialized (
    select o.id, o.created_at, o.renewal_of, o.cancelled_at
    from finance.orders o join selected_courses c on c.id = o.course
    where (p_group is null or o.group_id = p_group)
      and (executive or (can_finance and finance.allowed(caller_id, o.course, 'report'))
        or (o.payer = caller_id and finance.student_scope(caller_id, o.student)))
      and ((o.created_at >= start_time and o.created_at < end_time)
        or (o.cancelled_at >= start_time and o.cancelled_at < end_time)
        or exists (
          select 1 from finance.entitlements e where e.order_id = o.id
            and ((e.starts_at >= start_time and e.starts_at < end_time)
              or (e.grace_ends_at >= start_time and e.grace_ends_at < end_time))
        ))
  ),
  assignment_cohort as (
    select a.id, e.student_id, a.due_on
    from public.course_assignments a
    join visible_enrollments e on e.course_id = a.course_id and e.status = 'active'
    where a.due_on >= p_from and a.due_on < p_until
      and e.created_at < ((a.due_on + 1)::timestamp at time zone 'Africa/Cairo')
  ),
  exam_attempt_metrics as (
    select t.submitted_at, r.at as released_at, r.passed,
      case when r.maximum > 0 then round(10000 * r.score / r.maximum) end as score_bps
    from academic.attempts t
    join academic.exams x on x.id = t.exam
    join selected_courses c on c.id = x.course
    join academic.versions v on v.id = t.version
    left join lateral (
      select release.at, release.score, release.maximum, release.passed
      from academic.releases release where release.attempt = t.id
      order by release.revision desc limit 1
    ) r on true
    where v.state <> 'draft' and (p_group is null or x.group_id = p_group)
      and (academic.manage(x.course, x.group_id, caller_id)
        or (finance.student_scope(caller_id, t.student) and finance.access_allowed(t.student, x.course, x.group_id) and exists (
          select 1 from visible_enrollments e where e.course_id = x.course and e.student_id = t.student
        ))
        or (executive and (select count(*) from academic.rosters roster where roster.version = v.id) >= 5))
      and ((t.submitted_at >= start_time and t.submitted_at < end_time)
        or (r.at >= start_time and r.at < end_time))
  ),
  facts as (
    select p.created_at as happened, 'registered_accounts'::text as name, 1::numeric as value
    from public.profiles p
    where executive and p_course is null and p_group is null and p_grade is null and p_subject is null and p_teacher is null and p_stage is null and p.created_at >= start_time and p.created_at < end_time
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
    select a.submitted_at, 'assignments_submitted', 1
    from public.course_assignment_submissions a
    join public.course_assignments task on task.id = a.assignment_id
    where a.submitted_at >= start_time and a.submitted_at < end_time
      and exists (select 1 from visible_enrollments e where e.course_id = task.course_id and e.student_id = a.student_id)
    union all
    select cohort.due_on::timestamp at time zone 'Africa/Cairo', metric.name, 1
    from assignment_cohort cohort
    left join public.course_assignment_submissions s on s.assignment_id = cohort.id and s.student_id = cohort.student_id
    cross join lateral (values
      ('assignments_due'),
      (case when s.submitted_at < ((cohort.due_on + 1)::timestamp at time zone 'Africa/Cairo')
        then 'assignments_completed_on_time' end)
    ) metric(name) where metric.name is not null
    union all
    select e.submitted_at, 'exams_submitted', 1 from exam_attempt_metrics e
    union all
    select e.released_at, metric.name, metric.value
    from exam_attempt_metrics e cross join lateral (values
      ('exams_released_results', 1::numeric),
      (case when e.passed then 'exams_passed' else 'exams_failed' end, 1::numeric),
      ('exams_score_basis_points', e.score_bps),
      (case
        when e.score_bps < 5000 then 'exams_score_under_fifty'
        when e.score_bps < 7000 then 'exams_score_fifty_to_sixty_nine'
        when e.score_bps < 9000 then 'exams_score_seventy_to_eighty_nine'
        when e.score_bps is not null then 'exams_score_ninety_to_hundred'
      end, 1::numeric)
    ) metric(name,value) where metric.name is not null and metric.value is not null
    union all
    select o.created_at, 'subscriptions_requested', 1 from scoped_orders o
    union all
    select o.created_at, 'subscriptions_renewal_requested', 1 from scoped_orders o where o.renewal_of is not null
    union all
    select o.cancelled_at, 'subscriptions_cancelled', 1 from scoped_orders o where o.cancelled_at is not null
    union all
    select e.starts_at, 'subscriptions_activated', 1 from finance.entitlements e
    join scoped_orders o on o.id = e.order_id where e.starts_at <= statement_timestamp()
    union all
    select e.grace_ends_at, 'subscriptions_expired', 1 from finance.entitlements e
    join scoped_orders o on o.id = e.order_id
    where e.grace_ends_at <= statement_timestamp() and (e.revoked_at is null or e.revoked_at > e.grace_ends_at)
    union all
    select (p_until - 1)::timestamp at time zone 'Africa/Cairo', metric.name, metric.value
    from (
      select count(*) as available, count(completion.lesson_id) as completed
      from visible_enrollments e
      join public.course_units u on u.course_id = e.course_id
      join public.lessons l on l.unit_id = u.id
      left join public.lesson_completions completion
        on completion.lesson_id = l.id and completion.student_id = e.student_id and completion.completed_at < end_time
      where e.status = 'active' and e.created_at < end_time
    ) progress
    cross join lateral (values ('progress_available_lessons', progress.available),
      ('progress_completed_lessons', progress.completed)) metric(name,value)
    where progress.available > 0
    union all
    select g.created_at, 'groups_created', 1 from public.learning_groups g
    join managed_courses c on c.id = g.course_id
    where (p_group is null or g.id = p_group) and (p_teacher is null or g.teacher_id = p_teacher)
    union all
    select p.created_at, 'registered_' || p.status, 1 from public.profiles p
    where executive and p_course is null and p_group is null and p_grade is null and p_subject is null
      and p_stage is null and p_teacher is null and p.created_at >= start_time and p.created_at < end_time
    union all
    select p.created_at, 'registered_current_' || r.role_code, 1
    from public.profiles p join public.account_roles r on r.user_id = p.user_id
    where executive and p_course is null and p_group is null and p_grade is null and p_subject is null
      and p_stage is null and p_teacher is null and p.created_at >= start_time and p.created_at < end_time
      and r.role_code in ('student', 'teacher')
    union all
    select s.starts_at, 'sessions_' || s.status, 1
    from period_sessions s where s.staff_visible
    union all
    select s.starts_at, 'attendance_' || coalesce(a.status, 'unmarked'), 1
    from period_sessions s
    join public.session_roster_entries r on r.session_id = s.id
    left join public.session_attendance a on a.session_id = r.session_id and a.student_id = r.student_id
    where s.status = 'completed' and (s.staff_visible
      or (s.remedial and liveschool_internal.can_read_attendance_row(s.id, r.student_id))
      or (not s.remedial and (
      finance.student_scope(caller_id, r.student_id)
      and exists (select 1 from visible_enrollments e where e.course_id = s.course_id and e.student_id = r.student_id)
      and finance.access_allowed(r.student_id, s.course_id, s.group_id)
    )))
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
    where executive and p_course is null and p_group is null and p_grade is null and p_subject is null and p_teacher is null and p_stage is null and a.created_at >= start_time and a.created_at < end_time
    union all
    select p.posted_at, 'finance_' || p.kind, p.amount_minor from visible_postings p
    union all
    select p.posted_at, 'finance_net_collections', p.amount_minor from visible_postings p
    where p.kind in ('collection', 'refund')
  ), daily as (
    select (f.happened at time zone 'Africa/Cairo')::date as day, f.name as metric, sum(f.value)::text as amount
    from facts f where f.happened >= start_time and f.happened < end_time group by 1, 2
  )
  select coalesce(jsonb_agg(to_jsonb(d) order by d.day desc, d.metric), '[]'::jsonb)
  into result from daily d;
  return result;
end;
$$;

revoke all on function public.reporting_activity(date, date, uuid, uuid, text, text, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.reporting_activity(date, date, uuid, uuid, text, text, uuid, text) to authenticated;

commit;
