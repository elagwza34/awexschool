begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $guard$ begin if not not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('resolve_session_change','finish_teaching_session','teacher_review_mark','session_change_list','request_session_change','review_session_request')) then raise exception 'Unexpected existing RPC';end if;end $guard$;
alter table public.session_attendance_events add column correction_reason text;
create function liveschool_internal.cover_candidates(p_session uuid) returns table(id uuid,name text)
language sql stable security definer set search_path='' as $$
 select p.user_id,p.display_name::text from public.class_sessions s
 left join public.learning_groups g on g.id=s.group_id and g.active and g.teacher_id=s.teacher_id
 left join public.courses c on c.id=g.course_id
 left join public.remedial_classes rc on rc.id=s.remedial_class_id and rc.teacher_id=s.teacher_id and rc.status in ('active','scheduled')
 join public.teacher_profiles t on t.subject_id=coalesce(c.subject_id,rc.subject_id)
 and t.onboarding_details->'grades' @> jsonb_build_array(coalesce(c.grade_id,rc.grade_id))
 join public.profiles p on p.user_id=t.user_id
 where s.id=p_session and s.status='scheduled' and s.starts_at>clock_timestamp() and p.user_id<>s.teacher_id
 and p.user_id<>auth.uid() and liveschool_internal.messaging_active(p.user_id,array['teacher'])
 and not exists(select from public.class_sessions other where other.id<>s.id and other.status<>'cancelled'
 and other.starts_at<s.ends_at and other.ends_at>s.starts_at
 and liveschool_internal.executor_for(other.id,other.teacher_id)=p.user_id)
$$;
revoke all on function liveschool_internal.executor_for(uuid,uuid),liveschool_internal.cover_candidates(uuid) from public,anon,authenticated;

create function liveschool_internal.prevent_cover_conflict() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='scheduled' and (exists(select from liveschool_internal.session_requests r
 where r.session_id=new.id and r.replacement is not null and
 (new.starts_at<>r.scheduled or new.teacher_id<>r.teacher or new.ends_at<>old.ends_at or new.group_id is distinct from old.group_id
 or new.remedial_class_id is distinct from old.remedial_class_id))
 or exists(select from liveschool_internal.session_requests r join public.class_sessions s on s.id=r.session_id
 where r.replacement=new.teacher_id and s.status='scheduled' and s.id<>new.id and s.starts_at<new.ends_at and s.ends_at>new.starts_at))
 then raise exception 'substitute_conflict' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function liveschool_internal.prevent_cover_conflict() from public,anon,authenticated;
create trigger protect_substitute before insert or update of starts_at,ends_at,teacher_id,group_id,remedial_class_id,status
 on public.class_sessions for each row execute function liveschool_internal.prevent_cover_conflict();

create function public.resolve_session_change(p_request uuid,p_reply text,p_substitute uuid default null,p_start timestamp default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare r liveschool_internal.session_requests; s public.class_sessions; new_time timestamptz; mins int; actor uuid:=auth.uid();
begin
 if not coalesce(liveschool_internal.has_active_role(actor,array['admin']),false)
 or num_nonnulls(p_start,p_substitute)<>1 or p_reply is null or length(trim(p_reply)) not between 1 and 500 then return false; end if;
 lock table public.class_sessions in share row exclusive mode;
 select * into r from liveschool_internal.session_requests where id=p_request and reviewed_at is null and teacher<>actor for update;
 if not found then return false; end if;
 select * into s from public.class_sessions where id=r.session_id and status='scheduled' and teacher_id=r.teacher
 and starts_at=r.scheduled and starts_at>clock_timestamp() for update;
 if not found or liveschool_internal.executor_for(s.id,s.teacher_id)<>s.teacher_id then return false; end if;
 if p_substitute is not null then
   perform 1 from public.teacher_profiles where user_id=p_substitute for share;
   if not found or not exists(select from liveschool_internal.cover_candidates(s.id) where id=p_substitute) then return false; end if;
 else
   new_time:=p_start at time zone 'Africa/Cairo';
   if not isfinite(new_time) or new_time<=now() or new_time=s.starts_at or new_time at time zone 'Africa/Cairo'<>p_start
     or exists(select from public.session_roster_entries where session_id=s.id and enrolled_at>new_time) then return false; end if;
   mins:=extract(epoch from s.ends_at-s.starts_at)::int/60;
   if s.ends_at-s.starts_at<>make_interval(mins=>mins) then return false; end if;
   if s.group_id is not null then
     if public.manage_class_session(s.id,s.group_id,s.teacher_id,s.title,new_time,mins,false) is distinct from s.id then raise exception 'reschedule_failed'; end if;
   else
     if public.manage_remedial_session(s.remedial_class_id,s.id,s.title,new_time,mins,'save',null) is distinct from s.id then raise exception 'reschedule_failed'; end if;
   end if;
 end if;
 update liveschool_internal.session_requests set decision=case when p_substitute is null then 'reschedule' else 'substitute' end,
 replacement=p_substitute,new_start=new_time,reviewer=actor,reviewed_at=clock_timestamp(),reply=trim(p_reply) where id=r.id;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select id,'schedule_reply',r.id::text,s.id from unnest(array[r.teacher,p_substitute]) id where id is not null on conflict do nothing;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select student_id,'session_changed',r.id::text,s.id from public.session_roster_entries where session_id=s.id on conflict do nothing;
 return true;
end $$;

create function public.finish_teaching_session(p_session uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare s public.class_sessions;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['teacher']),false) then return false; end if;
 select * into s from public.class_sessions where id=p_session and status='scheduled' and ends_at<=clock_timestamp()
 and liveschool_internal.executor_for(id,teacher_id)=auth.uid() for update;
 if not found or not exists(select from public.session_roster_snapshots where session_id=s.id)
 or exists(select from liveschool_internal.session_requests where session_id=s.id and reviewed_at is null)
 or not (exists(select from public.learning_groups where id=s.group_id and active and teacher_id=s.teacher_id)
 or exists(select from public.remedial_classes where id=s.remedial_class_id and teacher_id=s.teacher_id and status in ('active','completed')))
 then return false; end if;
 update public.class_sessions set status='completed' where id=s.id;
 perform finance.log('session_completed',s.id,null,to_jsonb(auth.uid()),'Executor marked session complete');
 return true;
end $$;
revoke all on function public.resolve_session_change(uuid,text,uuid,timestamp),public.finish_teaching_session(uuid) from public,anon;
grant execute on function public.resolve_session_change(uuid,text,uuid,timestamp),public.finish_teaching_session(uuid) to authenticated;


create or replace function public.teacher_review_mark(p_session uuid,p_student uuid,p_status text,p_previous text,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare s public.class_sessions; m public.session_attendance; stamp timestamptz;
begin
 perform 1 from public.profiles where user_id=auth.uid() and status='active' for update;
 if not found or not coalesce(liveschool_internal.has_active_role(auth.uid(),array['teacher']),false)
   or p_status is null or p_status not in ('present','late','absent') then return false; end if;
 select * into s from public.class_sessions where id=p_session and liveschool_internal.executor_for(id,teacher_id)=auth.uid() and status='completed' and ends_at<=now() for update;
 if not found or public.teacher_session_marks(p_session) is null then return false; end if;
 select * into m from public.session_attendance where session_id=p_session and student_id=p_student for update;
 if not exists(select from public.session_roster_entries where session_id=s.id and student_id=p_student and (enrolled_at is null or enrolled_at<=s.starts_at)) then return false; end if;
 if m.status='excused' then return false; end if;
 if m.status is distinct from p_previous then return false; end if;
 if m.teacher_reviewed_at is null and clock_timestamp()>=s.ends_at+(select make_interval(hours=>hours) from liveschool_internal.mark_rules where id=s.mark_rule) then return false; end if;
 if m.status is not null and m.status<>p_status and (p_reason is null or length(trim(p_reason)) not between 1 and 500) then return false; end if;
 if public.record_session_attendance(p_session,p_student,p_status) is not true then return false; end if;
 update public.session_attendance set teacher_reviewed_at=clock_timestamp()
 where session_id=p_session and student_id=p_student returning marked_at into stamp;
 if m.status is not null and m.status<>p_status then
   update public.session_attendance_events set correction_reason=trim(p_reason)
   where session_id=p_session and student_id=p_student and marked_at=stamp and marked_by=auth.uid() and new_status=p_status;
   if not found then raise exception 'missing attendance audit'; end if;
 end if;
 return true;
end $$;


create or replace function public.session_change_list(p_admin boolean) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'title',s.title,'name',p.display_name,'start',r.scheduled,
 'new_start',r.new_start,'candidates',case when p_admin then (select jsonb_agg(to_jsonb(x) order by x.name,x.id) from liveschool_internal.cover_candidates(s.id) x) end,
 'kind',r.kind,'reason',r.reason,'decision',r.decision,'reply',r.reply) order by r.created_at desc),'[]'::jsonb)
 from liveschool_internal.session_requests r join public.class_sessions s on s.id=r.session_id join public.profiles p on p.user_id=r.teacher
 where case when p_admin then r.reviewed_at is null and liveschool_internal.has_active_role(auth.uid(),array['admin'])
 else r.teacher=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']) end
$$;

create or replace function public.request_session_change(p_session uuid,p_kind text,p_reason text) returns boolean language plpgsql security definer set search_path='' as $$
declare s public.class_sessions; k uuid;
begin
 select * into s from public.class_sessions where id=p_session and teacher_id=auth.uid() and status='scheduled'
 and liveschool_internal.executor_for(id,teacher_id)=auth.uid() and ends_at>clock_timestamp() for update;
 if not found or not coalesce(liveschool_internal.messaging_active(auth.uid(),array['teacher']),false)
 or p_reason is null or length(trim(p_reason)) not between 1 and 500 or p_kind is null or p_kind not in ('cancel','change','absence','emergency')
 or (p_kind='absence' and s.starts_at<clock_timestamp()+interval '24 hours') then return false; end if;
 insert into liveschool_internal.session_requests(session_id,teacher,kind,reason,scheduled)
 values(s.id,s.teacher_id,p_kind,trim(p_reason),s.starts_at) on conflict do nothing returning id into k;
 if not found then return false; end if;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'schedule_request',k::text,k from public.account_roles where role_code='admin'
 and user_id<>auth.uid() and liveschool_internal.has_active_role(user_id,array['admin']) on conflict do nothing;
 return true;
end $$;


create function public.review_session_request(p_request uuid,p_action text,p_reply text) returns boolean language plpgsql security definer set search_path='' as $$
declare r liveschool_internal.session_requests; s public.class_sessions;
begin
 if not coalesce(liveschool_internal.has_active_role(auth.uid(),array['admin']),false)
 or p_action is null or p_action not in ('cancel','reject','refer') or p_reply is null or length(trim(p_reply)) not between 1 and 500 then return false; end if;
 select * into r from liveschool_internal.session_requests where id=p_request and reviewed_at is null and teacher<>auth.uid() for update;
 if not found then return false; end if;
 if p_action='cancel' then
 select * into s from public.class_sessions where id=r.session_id and teacher_id=r.teacher and status='scheduled' and starts_at=r.scheduled and starts_at>clock_timestamp() for update;
 if not found then return false; end if;
 update public.class_sessions set status='cancelled' where id=s.id;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select student_id,'schedule_cancelled',r.id::text,s.id from public.session_roster_entries where session_id=s.id on conflict do nothing;
 end if;
 update liveschool_internal.session_requests set decision=p_action,reply=trim(p_reply),reviewed_at=clock_timestamp(),reviewer=auth.uid() where id=r.id;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id) values(r.teacher,'schedule_reply',r.id::text,r.id);
 return true;
end $$;

create or replace function public.record_session_attendance(
  p_session uuid,
  p_student uuid,
  p_status text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
<<record_session_attendance>>
declare
  actor_id uuid := (select auth.uid());
  actor_status text;
  session public.class_sessions%rowtype;
  attendance public.session_attendance%rowtype;
  marked_at timestamptz := clock_timestamp();
begin
  if p_session is null or p_student is null or p_status is null then
    return false;
  end if;
  if p_status not in ('present', 'absent', 'late') then
    return false;
  end if;
  if actor_id is null then
    raise exception 'attendance_forbidden' using errcode = '42501';
  end if;

  select p.status into actor_status
  from public.profiles p
  where p.user_id = actor_id
  for update;
  if not found or actor_status <> 'active' then
    raise exception 'attendance_forbidden' using errcode = '42501';
  end if;

  perform 1 from public.account_roles r where r.user_id = actor_id for update;
  if not exists (
    select 1 from public.account_roles r
    where r.user_id = actor_id and r.role_code = 'teacher'
  ) then
    raise exception 'attendance_forbidden' using errcode = '42501';
  end if;

  select s.* into session
  from public.class_sessions s
  where s.id = p_session
  for update;
  if not found
     or liveschool_internal.executor_for(session.id,session.teacher_id) is distinct from actor_id
     or session.status = 'cancelled'
     or session.starts_at > marked_at then
    return false;
  end if;

  if session.remedial_class_id is not null and not exists (
    select 1 from public.remedial_classes c where c.id=session.remedial_class_id
      and c.teacher_id=session.teacher_id and c.status in ('active','completed')
      and exists (
        select 1 from public.remedial_memberships m
        where m.class_id=c.id and m.student_id=p_student and m.joined_at<=session.starts_at
          and (m.removed_at is null or m.removed_at>session.starts_at)
      )
  ) then return false; end if;

  if not exists (
    select 1 from public.session_roster_snapshots rs where rs.session_id = p_session
  ) then
    return false;
  end if;

  perform 1
  from public.session_roster_entries re
  where re.session_id = p_session and re.student_id = p_student
  for update;
  if not found then
    return false;
  end if;

  select sa.* into attendance
  from public.session_attendance sa
  where sa.session_id = p_session and sa.student_id = p_student
  for update;

  if found and attendance.status = p_status then
    return true;
  end if;

  if found then
    update public.session_attendance sa
    set status = p_status,
        marked_at = record_session_attendance.marked_at,
        marked_by = actor_id
    where sa.session_id = p_session and sa.student_id = p_student;
  else
    insert into public.session_attendance (session_id, student_id, status, marked_at, marked_by)
    values (p_session, p_student, p_status, marked_at, actor_id);
  end if;

  insert into public.session_attendance_events (
    session_id, student_id, previous_status, new_status, marked_by, marked_at
  ) values (
    p_session, p_student, attendance.status, p_status, actor_id, marked_at
  );

  return true;
end;
$function$;
revoke all on function liveschool_internal.cover_candidates(uuid),liveschool_internal.prevent_cover_conflict() from service_role;

revoke all on function public.resolve_session_change(p_request uuid, p_reply text, p_substitute uuid, p_start timestamp without time zone) from public,anon,service_role;
grant execute on function public.resolve_session_change(p_request uuid, p_reply text, p_substitute uuid, p_start timestamp without time zone) to authenticated;
revoke all on function public.finish_teaching_session(p_session uuid) from public,anon,service_role;
grant execute on function public.finish_teaching_session(p_session uuid) to authenticated;
revoke all on function public.teacher_review_mark(p_session uuid, p_student uuid, p_status text, p_previous text, p_reason text) from public,anon,service_role;
grant execute on function public.teacher_review_mark(p_session uuid, p_student uuid, p_status text, p_previous text, p_reason text) to authenticated;
revoke all on function public.session_change_list(p_admin boolean) from public,anon,service_role;
grant execute on function public.session_change_list(p_admin boolean) to authenticated;
revoke all on function public.request_session_change(p_session uuid, p_kind text, p_reason text) from public,anon,service_role;
grant execute on function public.request_session_change(p_session uuid, p_kind text, p_reason text) to authenticated;
revoke all on function public.review_session_request(p_request uuid, p_action text, p_reply text) from public,anon,service_role;
grant execute on function public.review_session_request(p_request uuid, p_action text, p_reply text) to authenticated;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('resolve_session_change','public.resolve_session_change(p_request uuid, p_reply text, p_substitute uuid, p_start timestamp without time zone) -> boolean','authenticated'),
('finish_teaching_session','public.finish_teaching_session(p_session uuid) -> boolean','authenticated'),
('teacher_review_mark','public.teacher_review_mark(p_session uuid, p_student uuid, p_status text, p_previous text, p_reason text) -> boolean','authenticated'),
('session_change_list','public.session_change_list(p_admin boolean) -> jsonb','authenticated'),
('request_session_change','public.request_session_change(p_session uuid, p_kind text, p_reason text) -> boolean','authenticated'),
('review_session_request','public.review_session_request(p_request uuid, p_action text, p_reply text) -> boolean','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 
 if (select md5(jsonb_agg(to_jsonb(c)-'correction_reason' order by c.id)::text) from public.session_attendance_events c) is distinct from '171545bcb2bd01cdd5851efa96158d78' or (select count(*) from public.session_attendance)<>1 or exists(select from liveschool_internal.session_requests) then raise exception 'Session state changed';end if;
end $verify$;
rollback;
select not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('resolve_session_change','finish_teaching_session','teacher_review_mark','session_change_list','request_session_change','review_session_request')) as rolled_back;
