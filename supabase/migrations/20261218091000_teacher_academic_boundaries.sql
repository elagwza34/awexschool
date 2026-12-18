begin;
create or replace function academic.manage(p_course uuid,p_group uuid,p_actor uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.courses c where c.id=p_course
    and (p_group is null or exists(select 1 from public.learning_groups g where g.id=p_group and g.course_id=c.id))
    and (
      (liveschool_internal.messaging_active(p_actor,array['admin']) and exists (
        select 1 from academic.scopes s where s.actor=p_actor and s.course=c.id and s.permission='admin'
      ))
      or (liveschool_internal.messaging_active(p_actor,array['teacher']) and (exists (
        select 1 from public.learning_groups g where g.id=p_group and g.course_id=c.id and g.teacher_id=p_actor and g.active
      )))
    )
  );
$$;
create or replace function liveschool_internal.messaging_academic(p_user uuid, p_teacher uuid, p_course uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select liveschool_internal.messaging_active(p_teacher, array['teacher'])
    and exists (
      select 1 from public.courses c join public.course_enrollments e on e.course_id = c.id
      where c.id = p_course and c.status = 'published' and e.status = 'active'
        and finance.access_allowed(e.student_id,c.id,null)
        and (exists (
          select 1 from public.learning_groups g join public.group_members m on m.group_id=g.id
          where g.course_id=c.id and g.active and g.teacher_id=p_teacher and m.student_id=e.student_id and finance.access_allowed(e.student_id,c.id,g.id)
        ))
        and liveschool_internal.messaging_active(e.student_id, array['student'])
        and ((e.student_id = p_user and liveschool_internal.messaging_active(p_user, array['student']))
          or (liveschool_internal.messaging_active(p_user, array['parent']) and exists (
            select 1 from public.guardian_links g where g.student_id = e.student_id and g.guardian_id = p_user
          )))
    );
$$;

create function liveschool_internal.teacher_assignment_event() returns trigger language plpgsql
security definer set search_path='' as $$
begin
  if tg_table_name='course_assignments' then
    perform liveschool_internal.notify_learner(e.student_id,'assignment_new',new.id::text,new.id)
    from public.course_enrollments e where e.course_id=new.course_id and e.status='active'
      and finance.access_allowed(e.student_id,e.course_id,new.group_id)
      and (new.group_id is null or exists(select from public.group_members m
        where m.group_id=new.group_id and m.student_id=e.student_id));
  else
    perform liveschool_internal.notify_event(t.teacher_id,'assignment_submitted',
      new.assignment_id::text||':'||new.student_id::text||':'||txid_current()::text,new.assignment_id)
    from (select distinct g.teacher_id from public.course_assignments a
      join public.learning_groups g on g.course_id=a.course_id and g.active
      join public.group_members m on m.group_id=g.id
      where a.id=new.assignment_id and m.student_id=new.student_id
      and (a.group_id is null or g.id=a.group_id)
      and liveschool_internal.messaging_active(g.teacher_id,array['teacher'])) t;
  end if;
  return new;
end $$;
revoke all on function liveschool_internal.teacher_assignment_event() from public,anon,authenticated;
create or replace trigger notify_new_assignment after insert on public.course_assignments
  for each row execute function liveschool_internal.teacher_assignment_event();
create or replace trigger notify_assignment_submission after insert or update of response on public.course_assignment_submissions
  for each row execute function liveschool_internal.teacher_assignment_event();

create function public.teacher_work_summary() returns jsonb language sql stable security definer set search_path='' as $$
with actor as (select auth.uid() id where liveschool_internal.messaging_active(auth.uid(),array['teacher'])),
groups as (select g.* from public.learning_groups g join actor on actor.id=g.teacher_id where g.active),
classes as (select r.id from public.remedial_classes r join actor on actor.id=r.teacher_id where r.status in ('active','scheduled')),
students as (
  select m.student_id from public.group_members m join groups g on g.id=m.group_id
  union select m.student_id from public.remedial_memberships m join classes c on c.id=m.class_id where m.removed_at is null
), marks as (
  select a.status from public.class_sessions s join actor on actor.id=s.teacher_id
  join public.session_attendance a on a.session_id=s.id where s.status='completed'
)
select jsonb_build_object(
  'students',(select count(*) from students where liveschool_internal.messaging_active(student_id,array['student'])),
  'groups',(select count(*) from groups),'classes',(select count(*) from classes),
  'exams',(select count(*) from academic.versions v join academic.exams x on x.id=v.exam
    join groups g on g.id=x.group_id and g.course_id=x.course where v.state='published' and v.opens_at>now()),
  'grading',(select count(*) from public.course_assignment_submissions s join public.course_assignments a on a.id=s.assignment_id
    where s.feedback is null and a.archived_at is null and liveschool_internal.messaging_active(s.student_id,array['student'])
      and exists(select from groups g join public.group_members m on m.group_id=g.id where g.course_id=a.course_id
        and (a.group_id is null or a.group_id=g.id) and m.student_id=s.student_id)),
  'present',(select count(*) from marks where status='present'),
  'late',(select count(*) from marks where status='late'),
  'absent',(select count(*) from marks where status='absent')
) from actor;
$$;
revoke all on function public.teacher_work_summary() from public,anon;
grant execute on function public.teacher_work_summary() to authenticated;

create function public.teacher_earning_entries() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',e.id,'amount',e.amount_minor::text,'course',c.title,'group',g.name,'session',s.title,
    'approved',e.approved_at,'reserved',p.approved_at,'paid',p.settled_at,'payout',p.amount_minor::text,
    'adjustments',(select jsonb_agg(jsonb_build_object('at',h.recorded_at,'before',h.prior::text,'after',h.current_value::text)
      order by h.recorded_at,h.id) from finance.audit h where h.target=e.id and h.action='earning_refund_adjustment'
      and jsonb_typeof(h.prior)='number' and jsonb_typeof(h.current_value)='number')
  ) order by e.approved_at desc nulls first,e.id),'[]'::jsonb)
  from finance.earnings e join finance.agreements a on a.id=e.agreement and a.teacher=e.teacher
    join public.courses c on c.id=a.course left join public.learning_groups g on g.id=a.group_id
    left join public.class_sessions s on s.id=e.session_id and s.teacher_id=e.teacher
    left join finance.payouts p on p.earning=e.id
  where e.teacher=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']);
$$;
revoke all on function public.teacher_earning_entries() from public,anon;
grant execute on function public.teacher_earning_entries() to authenticated;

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
          or (teaching and (exists (
            select 1 from public.group_members gm
            join public.learning_groups g on g.id = gm.group_id
            where gm.student_id = e.student_id and g.course_id = e.course_id
              and g.teacher_id = caller_id and g.active and liveschool_internal.messaging_active(e.student_id,array['student'])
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
    where (a.group_id is null or exists (
      select from public.group_members gm join public.learning_groups g on g.id=gm.group_id
      where gm.student_id=e.student_id and gm.group_id=a.group_id and (p_group is null or p_group=g.id)
        and (not teaching or g.teacher_id=caller_id or exists(select from managed_courses mc where mc.id=a.course_id))
    )) and a.due_on >= p_from and a.due_on < p_until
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
      and (task.group_id is null or exists (
        select from public.learning_groups g where g.id=task.group_id and (p_group is null or p_group=g.id)
        and (not teaching or g.teacher_id=caller_id or exists(select from managed_courses mc where mc.id=task.course_id))
      ))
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

create function public.teacher_service_report(p_group uuid,p_class uuid,p_from date,p_until date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); service_course uuid; result jsonb;
begin
 if not coalesce(liveschool_internal.messaging_active(actor,array['teacher']),false)
   or num_nonnulls(p_group,p_class)<>1 or p_from is null or p_until is null or not isfinite(p_from)
   or not isfinite(p_until) or p_until<=p_from or p_until-p_from>93 then return null; end if;
 if p_group is not null then
   select course_id into service_course from public.learning_groups where id=p_group and teacher_id=actor and active;
   if not found then return null; end if;
 elsif not exists(select from public.remedial_classes where id=p_class and teacher_id=actor and status in ('active','scheduled','completed')) then return null;
 end if;
 with members as (
   select student_id from public.group_members where group_id=p_group
   union select student_id from public.remedial_memberships where class_id=p_class and removed_at is null
 ), roster as (
   select r.student_id,a.status from public.class_sessions s
   join public.session_roster_entries r on r.session_id=s.id
   left join public.session_attendance a on a.session_id=s.id and a.student_id=r.student_id
   where s.teacher_id=actor and (s.group_id=p_group or s.remedial_class_id=p_class) and s.status='completed'
    and s.starts_at>=p_from::timestamp at time zone 'Africa/Cairo' and s.starts_at<p_until::timestamp at time zone 'Africa/Cairo'
 )
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',m.student_id,'name',p.display_name,
   'eligible',attendance.total,'present',attendance.present,'late',attendance.late,'absent',attendance.absent,
   'due',tasks.due,'submitted',tasks.submitted,'grades',grades.history
 ) order by p.display_name,m.student_id),'[]'::jsonb) into result
 from members m join public.profiles p on p.user_id=m.student_id
 cross join lateral (
   select count(*) total,count(*) filter(where status='present') present,
     count(*) filter(where status='late') late,count(*) filter(where status='absent') absent
   from roster r where r.student_id=m.student_id
 ) attendance
 cross join lateral (
   select count(*) due,count(s.student_id) submitted from public.course_assignments a
   left join public.course_assignment_submissions s on s.assignment_id=a.id and s.student_id=m.student_id
   where a.group_id=p_group and a.course_id=service_course and a.due_on>=p_from and a.due_on<p_until
 ) tasks
 cross join lateral (
   select jsonb_agg(jsonb_build_object('title',v.title,'score',r.score,'maximum',r.maximum,'released',r.at) order by r.at desc) history
   from academic.exams x join academic.attempts t on t.exam=x.id and t.student=m.student_id
   join academic.versions v on v.id=t.version
   join lateral (select * from academic.releases where attempt=t.id order by revision desc limit 1) r on true
   where x.group_id=p_group and x.course=service_course and r.at>=p_from::timestamp at time zone 'Africa/Cairo'
     and r.at<p_until::timestamp at time zone 'Africa/Cairo'
 ) grades
 where liveschool_internal.messaging_active(m.student_id,array['student']);
 return result;
end $$;
revoke all on function public.teacher_service_report(uuid,uuid,date,date) from public,anon;
grant execute on function public.teacher_service_report(uuid,uuid,date,date) to authenticated;
create function public.teacher_attendance_history(p_session uuid)
returns table(student_name text,previous_status text,new_status text,marked_at timestamptz)
language sql stable security definer set search_path='' as $$
 select r.display_name, e.previous_status,e.new_status,e.marked_at
 from public.session_attendance_events e join public.class_sessions s on s.id=e.session_id
 join public.session_roster_entries r on r.session_id=s.id and r.student_id=e.student_id
 where s.id=p_session and s.teacher_id=auth.uid() and s.status<>'cancelled'
 and liveschool_internal.messaging_active(auth.uid(),array['teacher'])
 and e.previous_status is not null and e.previous_status<>e.new_status
 order by e.marked_at desc;
$$;
revoke all on function public.teacher_attendance_history(uuid) from public,anon;
grant execute on function public.teacher_attendance_history(uuid) to authenticated;

-- Never infer authorship for legacy rows. Scoped administrators retain the existing management path.
alter table academic.exams add column created_by uuid;
create function academic.exam_responsible(p_exam uuid,p_student uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from academic.exams e where e.id=p_exam and (
   (liveschool_internal.messaging_active(auth.uid(),array['admin']) and exists (
     select from academic.scopes sc where sc.actor=auth.uid() and sc.course=e.course and sc.permission='admin'))
   or (e.created_by=auth.uid() and academic.manage(e.course,e.group_id,auth.uid())
     and (p_student is null or academic.eligible(e.id,p_student)))
 ));
$$;
revoke all on function academic.exam_responsible(uuid,uuid) from public,anon,authenticated;
create or replace function public.exam_save_draft(p_exam uuid,p_course uuid,p_group uuid,p_settings jsonb,p_questions jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare x academic.exams; v uuid; item record;
begin
  if not academic.manage(p_course,p_group,auth.uid()) then raise exception 'exam_denied' using errcode='42501'; end if;
  if jsonb_typeof(p_questions) is distinct from 'array' or jsonb_array_length(p_questions) not between 1 and 200 or octet_length(p_questions::text)>600000 then
    raise exception 'exam_invalid_questions' using errcode='22023';
  end if;
  if p_exam is null then
    insert into academic.exams(course,group_id,created_by) values(p_course,p_group,auth.uid()) returning * into x;
  else
    select * into x from academic.exams where id=p_exam for update;
    if not found or not academic.exam_responsible(x.id,null) or x.course<>p_course or x.group_id is distinct from p_group then raise exception 'exam_denied' using errcode='42501'; end if;
  end if;
  if exists(select 1 from academic.answer_reviews where exam=x.id) then raise exception 'exam_answer_review_frozen' using errcode='22023'; end if;
  select id into v from academic.versions where exam=x.id and state='draft' order by revision desc limit 1 for update;
  if found then
    update academic.versions set title=p_settings->>'title',instructions=coalesce(p_settings->>'instructions',''),
      opens_at=(p_settings->>'opens_at')::timestamptz,closes_at=(p_settings->>'closes_at')::timestamptz,
      duration_seconds=(p_settings->>'duration_seconds')::integer,
      attempt_limit=coalesce((p_settings->>'attempt_limit')::integer,1),pass_percent=(p_settings->>'pass_percent')::numeric
      where id=v;
    delete from academic.questions where version=v;
  else
    insert into academic.versions(exam,revision,title,instructions,opens_at,closes_at,duration_seconds,attempt_limit,pass_percent)
    select x.id,coalesce(max(revision),0)+1,p_settings->>'title',coalesce(p_settings->>'instructions',''),
      (p_settings->>'opens_at')::timestamptz,(p_settings->>'closes_at')::timestamptz,
      (p_settings->>'duration_seconds')::integer,coalesce((p_settings->>'attempt_limit')::integer,1),(p_settings->>'pass_percent')::numeric
      from academic.versions where exam=x.id returning id into v;
  end if;
  for item in select value as q,ordinality as n from jsonb_array_elements(p_questions) with ordinality loop
    insert into academic.questions(version,ordinal,kind,prompt,options,answer_key,scoring,points)
    values(v,item.n,item.q->>'kind',item.q->>'prompt',coalesce(item.q->'options','[]'),
      nullif(item.q->'answer_key','null'),coalesce(item.q->>'scoring',case when item.q->>'kind' in ('essay','short') then 'manual' else 'exact' end),
      (item.q->>'points')::numeric);
  end loop;
  return v;
end;
$$;

create or replace function public.exam_transition(p_version uuid,p_state text)
returns void language plpgsql security definer set search_path='' as $$
declare x academic.exams; v academic.versions; prior academic.versions; event_name text;
begin
  select e.* into x from academic.exams e join academic.versions w on w.exam=e.id where w.id=p_version for update of e;
  if not found or not academic.exam_responsible(x.id,null) then raise exception 'exam_denied' using errcode='42501'; end if;
  select * into v from academic.versions where id=p_version;
  if exists(select 1 from academic.answer_reviews where exam=x.id) then raise exception 'exam_answer_review_frozen' using errcode='22023'; end if;
  if p_state='published' and v.state='draft' and v.closes_at>clock_timestamp() then
    perform pg_advisory_xact_lock(hashtextextended('academic.answer_reviews',0));
    if exists(select 1 from academic.questions q join academic.questions disclosed
        on q.kind=disclosed.kind and q.prompt=disclosed.prompt and q.options=disclosed.options and q.answer_key @> disclosed.answer_key and disclosed.answer_key @> q.answer_key
      join academic.versions pv on pv.id=disclosed.version join academic.answer_reviews reviewed on reviewed.exam=pv.exam
      where q.version=v.id)
    then raise exception 'exam_question_already_disclosed' using errcode='22023'; end if;
    if not exists(select 1 from academic.questions where version=v.id) or exists(
      select 1 from academic.questions q where q.version=v.id and (
        (q.kind in ('single','boolean','multiple') and (
          jsonb_array_length(q.options)<2 or (q.kind='boolean' and jsonb_array_length(q.options)<>2)
          or exists(select 1 from jsonb_array_elements(q.options) o where jsonb_typeof(o)<>'string')
          or case when jsonb_typeof(q.answer_key)='array' then
            jsonb_array_length(q.answer_key)=0 or (q.kind<>'multiple' and jsonb_array_length(q.answer_key)<>1)
            or (select count(distinct k) from jsonb_array_elements(q.answer_key) k)<>jsonb_array_length(q.answer_key)
            or exists(select 1 from jsonb_array_elements(q.answer_key) k where not exists(
              select 1 from generate_series(0,jsonb_array_length(q.options)-1) i where to_jsonb(i)=k
            ))
          else true end
        ))
        or (q.kind='short' and q.scoring='exact' and (jsonb_typeof(q.answer_key)<>'string' or length(trim(q.answer_key#>>'{}'))=0))
      )
    ) then raise exception 'exam_invalid_key' using errcode='22023'; end if;
    select * into prior from academic.versions where exam=x.id and state='published';
    event_name:=case when prior.id is not null and (prior.opens_at,prior.closes_at) is distinct from (v.opens_at,v.closes_at)
        then 'exam_rescheduled' else 'exam_published' end;
    update academic.versions set state='closed' where exam=x.id and state='published';
    update academic.versions set state='published' where id=v.id;
    perform liveschool_internal.notify_event(e.student_id,event_name,v.id::text,x.id)
      from public.course_enrollments e where e.course_id=x.course and academic.eligible(x.id,e.student_id);
  elsif (p_state='closed' and v.state='published') or (p_state='archived' and v.state='closed') then
    update academic.versions set state=p_state where id=v.id;
  else raise exception 'exam_invalid_transition' using errcode='22023';
  end if;
end;
$$;

create or replace function public.exam_staff_versions()
returns table(exam uuid,version uuid,course uuid,group_id uuid,title text,state text,revision integer)
language sql stable security definer set search_path='' as $$
 select e.id,v.id,e.course,e.group_id,v.title,v.state,v.revision
 from academic.versions v join academic.exams e on e.id=v.exam
 where academic.exam_responsible(e.id,null) order by e.id,v.revision desc;
$$;

create or replace function public.exam_staff_preview(p_version uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('settings',to_jsonb(v),'course',e.course,'group_id',e.group_id,
   'questions',(select jsonb_agg(to_jsonb(q)-'version' order by q.ordinal)
       from academic.questions q where q.version=v.id))
 from academic.versions v join academic.exams e on e.id=v.exam
 where v.id=p_version and academic.exam_responsible(e.id,null);
$$;

create or replace function public.exam_grade_queue(p_version uuid)
returns table(id uuid,student uuid,student_name text,submitted_at timestamptz,released boolean)
language sql stable security definer set search_path='' as $$
 select a.id,a.student,p.display_name,a.submitted_at,exists(select 1 from academic.releases r where r.attempt=a.id)
 from academic.attempts a join academic.exams e on e.id=a.exam join public.profiles p on p.user_id=a.student
 where a.version=p_version and academic.exam_responsible(e.id,a.student)
 order by a.submitted_at,a.id;
$$;

create or replace function public.exam_grade_view(p_attempt uuid)
returns table(ordinal integer,prompt text,response jsonb,maximum numeric,awarded numeric,feedback text)
language sql stable security definer set search_path='' as $$
 select q.ordinal,q.prompt,b.response,q.points,h.points,h.feedback
 from academic.attempts a join academic.exams e on e.id=a.exam
 join academic.questions q on q.version=a.version
 left join academic.answers b on b.attempt=a.id and b.ordinal=q.ordinal
 left join lateral (select g.points,g.feedback from academic.grade_history g where g.attempt=a.id and g.ordinal=q.ordinal
   order by g.revision desc limit 1) h on true
 where a.id=p_attempt and a.submitted_at is not null and academic.exam_responsible(e.id,a.student)
 order by q.ordinal;
$$;

create or replace function public.exam_grade_question(p_attempt uuid,p_ordinal integer,p_points numeric,p_feedback text,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare a academic.attempts; x academic.exams; q academic.questions; old_grade academic.grade_history;
begin
  select * into a from academic.attempts where id=p_attempt for update;
  select * into x from academic.exams where id=a.exam;
  if a.submitted_at is null or not academic.exam_responsible(x.id,a.student) then raise exception 'exam_denied' using errcode='42501'; end if;
  select * into q from academic.questions where version=a.version and ordinal=p_ordinal;
  if not found or p_points is null or p_points not between 0 and q.points or p_points<>round(p_points,2)
    or length(coalesce(p_feedback,''))>5000 then raise exception 'exam_invalid_score' using errcode='22023'; end if;
  select * into old_grade from academic.grade_history where attempt=a.id and ordinal=q.ordinal order by revision desc limit 1;
  if found and (old_grade.points,old_grade.feedback) is not distinct from (p_points,p_feedback) then return; end if;
  if (old_grade.revision is not null or q.scoring<>'manual') and nullif(trim(p_reason),'') is null then
    raise exception 'exam_correction_reason_required' using errcode='22023';
  end if;
  insert into academic.grade_history(attempt,version,ordinal,revision,points,feedback,actor,reason)
    values(a.id,a.version,q.ordinal,coalesce(old_grade.revision,0)+1,p_points,p_feedback,auth.uid(),p_reason);
  if old_grade.revision is not null then
    insert into academic.audit(actor,action,subject,previous,current_value,reason)
    values(auth.uid(),'grade_correction',a.id,to_jsonb(old_grade),
      jsonb_build_object('ordinal',q.ordinal,'points',p_points,'feedback',p_feedback),trim(p_reason));
  end if;
  if not exists(select 1 from academic.questions w where w.version=a.version and not exists(
      select 1 from academic.grade_history h where h.attempt=a.id and h.ordinal=w.ordinal))
    then perform liveschool_internal.notify_event(a.student,'exam_graded',a.id::text,a.exam); end if;
end;
$$;

create or replace function public.exam_release(p_attempt uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare a academic.attempts; x academic.exams; previous academic.releases; latest jsonb;
        score numeric; maximum numeric; threshold numeric; next_revision integer;
begin
  select * into a from academic.attempts where id=p_attempt for update;
  select * into x from academic.exams where id=a.exam;
  if a.submitted_at is null or not academic.exam_responsible(x.id,a.student) then raise exception 'exam_denied' using errcode='42501'; end if;
  select v.pass_percent into threshold from academic.versions v where v.id=a.version;
  select sum(h.points),sum(q.points),jsonb_agg(jsonb_build_object('ordinal',q.ordinal,'points',h.points,
    'maximum',q.points,'feedback',h.feedback,'grade_revision',h.revision) order by q.ordinal)
  into score,maximum,latest from academic.questions q
  left join lateral (select * from academic.grade_history g where g.attempt=a.id and g.ordinal=q.ordinal order by revision desc limit 1) h on true
  where q.version=a.version
  having count(*)=count(h.points) and count(*)>0;
  if not found then raise exception 'exam_grading_incomplete' using errcode='22023'; end if;
  select * into previous from academic.releases where attempt=a.id order by revision desc limit 1;
  if found and previous.details=latest then return previous.revision; end if;
  next_revision:=coalesce(previous.revision,0)+1;
  insert into academic.releases(attempt,revision,actor,score,maximum,passed,details)
    values(a.id,next_revision,auth.uid(),score,maximum,score*100>=threshold*maximum,latest);
  perform liveschool_internal.notify_learner(a.student,case when next_revision=1 then 'exam_result' else 'exam_corrected' end,
    a.id::text||':'||next_revision::text,a.exam);
  return next_revision;
end;
$$;

create or replace function public.exam_release_answers(p_exam uuid,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare x academic.exams;
begin
  select * into x from academic.exams where id=p_exam for update;
  if not found or not academic.exam_responsible(x.id,null) then raise exception 'exam_denied' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('academic.answer_reviews',0));
  if nullif(trim(p_reason),'') is null
    or exists(select 1 from academic.questions q join academic.versions base on base.id=q.version
      join academic.questions shared on shared.kind=q.kind and shared.prompt=q.prompt and shared.options=q.options and shared.answer_key @> q.answer_key and q.answer_key @> shared.answer_key
      join academic.versions other on other.id=shared.version
      where base.exam=x.id and other.exam<>x.id and (
        (other.state='published' and other.closes_at>clock_timestamp())
        or exists(select 1 from academic.attempts active where active.version=other.id and active.submitted_at is null)))
    or exists(select 1 from academic.attempts where exam=x.id and submitted_at is null)
    or exists(select 1 from academic.versions where exam=x.id and state<>'archived')
    or not exists(select 1 from academic.releases r join academic.attempts a on a.id=r.attempt where a.exam=x.id)
  then raise exception 'exam_answer_review_unavailable' using errcode='22023'; end if;
  insert into academic.answer_reviews(exam,actor) values(x.id,auth.uid()) on conflict do nothing;
  if found then
    insert into academic.audit(actor,action,subject,current_value,reason)
      values(auth.uid(),'answer_review_release',x.id,'true',trim(p_reason));
  end if;
end;
$$;

create or replace function public.exam_accommodate(p_exam uuid,p_student uuid,p_extra integer,p_attempt uuid,p_deadline timestamptz,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare x academic.exams; a academic.attempts; old_extra integer; closing timestamptz;
begin
  select * into x from academic.exams where id=p_exam for update;
  if not found or not academic.exam_responsible(x.id,p_student) then raise exception 'exam_denied' using errcode='42501'; end if;
  if nullif(trim(p_reason),'') is null or (p_extra is null and p_deadline is null) then raise exception 'exam_reason_required' using errcode='22023'; end if;
  if not academic.eligible(p_exam,p_student) then raise exception 'exam_denied' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_exam::text||':'||p_student::text,0));
  if p_extra is not null then
    select extra_attempts into old_extra from academic.accommodations where exam=p_exam and student=p_student;
    if p_extra<=coalesce(old_extra,0) then raise exception 'exam_invalid_extension' using errcode='22023'; end if;
    insert into academic.accommodations values(p_exam,p_student,p_extra)
      on conflict(exam,student) do update set extra_attempts=excluded.extra_attempts;
    insert into academic.audit(actor,action,subject,previous,current_value,reason)
      values(auth.uid(),'extra_attempts',p_exam,jsonb_build_object('student',p_student,'extra',coalesce(old_extra,0)),
        jsonb_build_object('student',p_student,'extra',p_extra),trim(p_reason));
  end if;
  if p_deadline is not null then
    select * into a from academic.attempts where id=p_attempt and exam=p_exam and student=p_student for update;
    select closes_at into closing from academic.versions where id=a.version;
    if not found or a.submitted_at is not null or a.deadline<=clock_timestamp()
      or p_deadline<=a.deadline or p_deadline>closing then raise exception 'exam_invalid_extension' using errcode='22023'; end if;
    update academic.attempts set deadline=p_deadline where id=a.id;
    insert into academic.audit(actor,action,subject,previous,current_value,reason)
      values(auth.uid(),'deadline_extension',a.id,to_jsonb(a.deadline),to_jsonb(p_deadline),trim(p_reason));
  end if;
end;
$$;

create or replace function public.exam_reports()
returns table(version uuid,title text,course_title text,group_name text,opens_at timestamptz,closes_at timestamptz,
  eligible_count bigint,absent bigint,incomplete bigint,submitted bigint,awaiting_grading bigint,
  failed bigint,passed bigint,average_score numeric,highest_score numeric)
language sql stable security definer set search_path='' as $$
 select v.id,v.title,c.title,g.name,v.opens_at,v.closes_at,
   stats.cohort,stats.absent,stats.incomplete,stats.submitted,stats.awaiting,
   case when access.scores then stats.failed end,case when access.scores then stats.passed end,
   case when access.scores then stats.average end,case when access.scores then stats.highest end
 from academic.versions v join academic.exams x on x.id=v.exam join public.courses c on c.id=x.course
 left join public.learning_groups g on g.id=x.group_id
 cross join lateral (
   select academic.exam_responsible(x.id,null) as staff,
     liveschool_internal.messaging_active(auth.uid(),array['owner']) as owner,
     (liveschool_internal.messaging_active(auth.uid(),array['manager']) and exists(select 1 from academic.scopes s
       where s.actor=auth.uid() and s.course=x.course and s.permission='manager')) as manager
 ) rights
 cross join lateral (select rights.staff or rights.owner as scores) access
 cross join lateral (
   select count(*) as cohort,count(*) filter(where a.started is null) as absent,
      count(*) filter(where a.started and not a.submitted) as incomplete,count(*) filter(where a.submitted) as submitted,
      count(*) filter(where a.submitted and not a.graded) as awaiting,
      count(*) filter(where best.passed=false) as failed,count(*) filter(where best.passed=true) as passed,
      avg(best.percent) as average,max(best.percent) as highest
   from (
     select r.student from academic.rosters r where r.version=v.id
     union
     select distinct e.student_id from public.course_enrollments e where v.roster_frozen_at is null
       and e.course_id=x.course and academic.eligible(x.id,e.student_id)
   ) roster
   left join lateral (select bool_or(true) started,bool_or(t.submitted_at is not null) submitted,
     bool_or(t.submitted_at is not null and not exists(select 1 from academic.questions q where q.version=v.id
       and not exists(select 1 from academic.grade_history h where h.attempt=t.id and h.ordinal=q.ordinal))) graded
     from academic.attempts t where t.version=v.id and t.student=roster.student) a on true
   left join lateral (
     select release.score*100/release.maximum as percent,release.passed from academic.attempts t
     join lateral (select * from academic.releases r where r.attempt=t.id order by revision desc limit 1) release on true
     where t.student=roster.student and t.version=v.id order by percent desc,t.started_at desc,t.id limit 1
   ) best on true
 ) stats
 where v.state<>'draft' and (rights.staff or ((rights.owner or rights.manager) and stats.cohort>=5))
 order by v.opens_at desc,v.id;
$$;

create or replace function public.exam_item_report(p_version uuid)
returns table(ordinal integer,prompt text,answered bigint,average_points numeric,maximum numeric)
language sql stable security definer set search_path='' as $$
 select q.ordinal,q.prompt,count(answer.response),avg(grades.points),q.points
 from academic.questions q join academic.versions v on v.id=q.version join academic.exams x on x.id=v.exam
 left join lateral (
   select distinct on(a.student) a.id from academic.attempts a
   join lateral (select * from academic.releases r where r.attempt=a.id order by revision desc limit 1) rel on true
   where a.version=q.version
   order by a.student,rel.score/rel.maximum desc,a.started_at desc,a.id
 ) best on true
 left join academic.answers answer on answer.attempt=best.id and answer.ordinal=q.ordinal
 left join lateral (
   select (item->>'points')::numeric as points from
    (select details from academic.releases r where r.attempt=best.id order by revision desc limit 1) r,
    jsonb_array_elements(r.details) item where (item->>'ordinal')::integer=q.ordinal
 ) grades on true
 where q.version=p_version and academic.exam_responsible(x.id,null)
 group by q.ordinal,q.prompt,q.points order by q.ordinal;
$$;
commit;
