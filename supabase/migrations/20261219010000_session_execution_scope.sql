begin;
set local lock_timeout='5s';
alter table liveschool_internal.session_requests
 drop constraint session_requests_decision_check,
 add constraint session_requests_decision_check check(decision in ('cancel','reject','refer','substitute','reschedule')),
 add column replacement uuid references public.profiles(user_id),
 add column new_start timestamptz;
create unique index single_session_substitute on liveschool_internal.session_requests(session_id) where replacement is not null;
create index teacher_replacement_schedule on liveschool_internal.session_requests(replacement,session_id) where replacement is not null;

create function liveschool_internal.executor_for(p_session uuid,p_original uuid) returns uuid
language sql stable security definer set search_path='' as $$
 select coalesce((select replacement from liveschool_internal.session_requests
 where session_id=p_session and teacher=p_original and decision='substitute'),p_original)
$$;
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

create or replace function public.teacher_session_marks(p_session uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_agg(jsonb_build_object('student',r.student_id,'name',r.display_name,'status',m.status,
 'connection',liveschool_internal.connection(s.id,r.student_id),'reviewed',m.teacher_reviewed_at,'open',now()<s.ends_at+(select make_interval(hours=>hours) from liveschool_internal.mark_rules where id=s.mark_rule)) order by r.display_name,r.student_id)
 from public.class_sessions s join public.session_roster_entries r on r.session_id=s.id
 left join public.session_attendance m on m.session_id=s.id and m.student_id=r.student_id
 where (r.enrolled_at is null or r.enrolled_at<=s.starts_at) and s.id=p_session and liveschool_internal.executor_for(s.id,s.teacher_id)=auth.uid() and s.status='completed' and s.ends_at<=now()
 and liveschool_internal.has_active_role(auth.uid(),array['teacher'])
 and (s.teacher_id=auth.uid() or clock_timestamp()<s.ends_at+(select make_interval(hours=>hours) from liveschool_internal.mark_rules where id=s.mark_rule))
 and exists(select from public.session_roster_snapshots where session_id=s.id)
 and (exists(select from public.learning_groups g where g.id=s.group_id and g.teacher_id=s.teacher_id and g.active)
 or exists(select from public.remedial_classes c where c.id=s.remedial_class_id and c.teacher_id=s.teacher_id and c.status in ('active','completed')));
$$;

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

create or replace function public.confirm_execution(p_session uuid) returns text language plpgsql security definer set search_path='' as $$
declare s public.class_sessions; a finance.agreements; c uuid; key uuid; result text; eligible boolean; actor uuid:=auth.uid();
begin
 perform 1 from public.profiles where user_id=actor and status='active' for update;
 if not found or not coalesce(liveschool_internal.has_active_role(actor,array['teacher']),false) then return null; end if;
 select * into s from public.class_sessions where id=p_session and liveschool_internal.executor_for(id,teacher_id)=actor and status='completed'
 and ends_at<=now() and starts_at<ends_at and group_id is not null for update;
 if not found then return null; end if;
 select outcome into result from finance.execution_confirmations where session_id=s.id and teacher=actor;
 if found then return result; end if;
 if public.teacher_session_marks(s.id) is null or exists(select from public.teacher_earnings where session_id=s.id)
 or exists(select from finance.earnings where session_id=s.id) then return null; end if;
 select bool_and(m.teacher_reviewed_at is not null) and bool_or(m.status in ('late','present')) into eligible
 from public.session_roster_entries r left join public.session_attendance m using(session_id,student_id)
 where r.session_id=s.id and (r.enrolled_at is null or r.enrolled_at<=s.starts_at);
 if exists(select from jsonb_array_elements(public.teacher_session_marks(s.id)) row_data where row_data->>'reviewed' is null) then return 'incomplete'; end if;
 if exists(select from liveschool_internal.session_sync where session_id=s.id and remote_id is not null)
 and not exists(select from liveschool_internal.presence where session_id=s.id and participant=actor and arrival<s.ends_at and departure>s.starts_at)
 then eligible:=false; end if;
 select course_id into strict c from public.learning_groups where id=s.group_id;
 perform pg_advisory_xact_lock(hashtextextended(actor::text||':'||c::text||':'||s.group_id::text,0));
 select * into a from finance.agreements where teacher=actor and course=c and (group_id=s.group_id or group_id is null)
 and starts_at<=s.starts_at and (ends_at is null or ends_at>s.starts_at)
 order by (group_id is not null) desc,starts_at desc,id limit 1 for share;
 result:='agreement';
 if a.requires_acceptance and a.mode='fixed' and a.created_by<>actor and (a.ends_at is null or a.ends_at>s.ends_at)
 and exists(select from finance.agreement_acceptances where agreement=a.id and teacher=actor and accepted_at<=s.starts_at) then
 result:=case when eligible then 'approved' else 'review' end;
 insert into finance.earnings(agreement,teacher,session_id,amount_minor,requested_by,approved_at)
 values(a.id,actor,s.id,a.fixed_minor,actor,case when eligible then clock_timestamp() end) returning id into key;
 if eligible then
 insert into finance.postings(course,group_id,currency,kind,amount_minor,source,actor)
 values(c,s.group_id,'EGP','earning',a.fixed_minor,key,actor);
 end if;
 end if;
 insert into finance.execution_confirmations(session_id,teacher,earning,outcome) values(s.id,actor,key,result);
 perform finance.log('execution_confirmed',s.id,null,jsonb_build_object('outcome',result,'earning',key),'Teacher confirmed execution');
 return result;
end $$;

create or replace function public.import_presence(p_provider text,p_remote text,p_event text,p_user uuid,p_in timestamptz,p_out timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 insert into liveschool_internal.presence
 select s.id,p_user,p_event,p_in,p_out from liveschool_internal.session_sync j join public.class_sessions s on s.id=j.session_id
 where j.provider=p_provider and j.remote_id=p_remote and j.state='done' and s.status<>'cancelled'
 and p_in<s.ends_at and p_out>s.starts_at and p_out<=clock_timestamp()
 and (p_user=liveschool_internal.executor_for(s.id,s.teacher_id) or exists(select from public.session_roster_entries r where r.session_id=s.id and r.student_id=p_user and (r.enrolled_at is null or r.enrolled_at<=s.starts_at)))
 on conflict do nothing;
 return found;
end $$;

create or replace function liveschool_internal.lock_session_earning() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.session_id is not null then
 perform 1 from public.class_sessions where id=new.session_id for update;
 if not exists(select from public.class_sessions where id=new.session_id and liveschool_internal.executor_for(id,teacher_id)=new.teacher)
 or exists(select from public.teacher_earnings where session_id=new.session_id)
 or exists(select from finance.earnings where session_id=new.session_id and teacher<>new.teacher)
 then raise exception 'session already booked' using errcode='23505'; end if;
 end if;
 return new;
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

create or replace function public.class_session_join_url(p_session uuid)
returns text language sql stable security definer set search_path='' as $$
  select m.join_url from public.session_meetings m
    join public.class_sessions s on s.id=m.session_id
    left join public.learning_groups g on g.id=s.group_id and g.active and g.teacher_id=s.teacher_id
  where s.id=p_session and s.status='scheduled'
    and (g.id is not null or exists(select 1 from public.remedial_classes c
      where c.id=s.remedial_class_id and c.status='active' and c.teacher_id=s.teacher_id))
    and statement_timestamp() < s.ends_at
    and ((liveschool_internal.executor_for(s.id,s.teacher_id)=auth.uid() and statement_timestamp() >= s.starts_at - interval '15 minutes' and liveschool_internal.messaging_active(auth.uid(),array['teacher']))
      or (statement_timestamp()>=s.starts_at and liveschool_internal.messaging_active(auth.uid(),array['student'])
        and (exists(select 1 from public.group_members gm where gm.group_id=g.id and gm.student_id=auth.uid() and finance.access_allowed(auth.uid(),g.course_id,g.id))
          or exists(select 1 from public.remedial_memberships rm
            where rm.class_id=s.remedial_class_id and rm.student_id=auth.uid() and rm.removed_at is null and finance.remedial_entitled(auth.uid(),rm.class_id)))
        and exists(select 1 from public.session_roster_entries r where r.session_id=s.id and r.student_id=auth.uid() and (r.enrolled_at is null or r.enrolled_at<=s.starts_at))));
$$;

create or replace function liveschool_internal.require_fixed_session() returns trigger language plpgsql security definer set search_path='' as $$
declare a finance.agreements; accepted timestamptz;
begin
 select * into strict a from finance.agreements where id=new.agreement for share;
 select accepted_at into accepted from finance.agreement_acceptances where agreement=a.id and teacher=a.teacher;
 if a.requires_acceptance and (accepted is null or new.session_id is null or new.teacher<>a.teacher or new.amount_minor<>a.fixed_minor
   or not exists(select from public.class_sessions s join public.learning_groups g on g.id=s.group_id
    where s.id=new.session_id and liveschool_internal.executor_for(s.id,s.teacher_id)=a.teacher and s.status='completed' and s.ends_at<=clock_timestamp()
    and g.course_id=a.course and (a.group_id is null or a.group_id=g.id) and s.starts_at>=greatest(accepted,a.starts_at)
    and (a.ends_at is null or s.starts_at<a.ends_at))) then raise exception 'agreement not effective' using errcode='23514'; end if;
 return new;
end $$;

create or replace function public.teacher_workspace() returns jsonb language sql stable security definer set search_path='' as $$
with actor as (select auth.uid() id where liveschool_internal.messaging_active(auth.uid(),array['teacher'])),
g as (select g.id,g.name,g.course_id,c.title course_title,g.weekday,g.starts_at_local,g.timezone,g.capacity,
 (select count(*) from public.group_members m where m.group_id=g.id) member_count
 from public.learning_groups g left join public.courses c on c.id=g.course_id join actor a on a.id=g.teacher_id where g.active),
r as (select r.id,r.name,r.status,r.starts_on,r.ends_on from public.remedial_classes r join actor a on a.id=r.teacher_id
 where r.status in ('scheduled','active','completed')),
s as (select s.id,s.group_id,s.title,s.starts_at,s.ends_at,s.status,coalesce(g.name,r.name) service,s.teacher_id<>a.id substitute,
 (select kind from liveschool_internal.session_requests where session_id=s.id and reviewed_at is null) pending,
 (select outcome from finance.execution_confirmations where session_id=s.id and teacher=a.id) execution
 from public.class_sessions s join actor a on a.id=liveschool_internal.executor_for(s.id,s.teacher_id)
 left join public.learning_groups g on g.id=s.group_id and g.teacher_id=s.teacher_id and g.active
 left join public.remedial_classes r on r.id=s.remedial_class_id and r.teacher_id=s.teacher_id and r.status in ('active','scheduled','completed')
 where (a.id=s.teacher_id or (s.status<>'cancelled' and clock_timestamp()<s.ends_at+(select make_interval(hours=>hours) from liveschool_internal.mark_rules where id=s.mark_rule)))
 and num_nonnulls(g.id,r.id)=1 and num_nonnulls(s.group_id,s.remedial_class_id)=1),
tasks as (select t.id,t.group_id,t.title,t.due_on,g.name service from public.course_assignments t join g on g.id=t.group_id and g.course_id=t.course_id
 where t.archived_at is null),
exams as (select v.id,e.group_id,v.title,v.opens_at,v.closes_at,g.name service from academic.versions v join academic.exams e on e.id=v.exam
 join g on g.id=e.group_id and g.course_id=e.course where v.state='published' and v.closes_at>now())
select jsonb_build_object(
 'summary',public.teacher_work_summary(),
 'courses',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'status',c.status) order by c.title,c.id)
 from public.courses c where c.teacher_id=a.id),'[]'),
 'groups',coalesce((select jsonb_agg(to_jsonb(g) order by name,id) from g),'[]'),
 'classes',coalesce((select jsonb_agg(to_jsonb(r) order by starts_on,id) from r),'[]'),
 'sessions',coalesce((select jsonb_agg(to_jsonb(s) order by starts_at,id) from s where ends_at>=now()-interval '93 days'),'[]'),
 'tasks',coalesce((select jsonb_agg(to_jsonb(tasks) order by due_on desc,id) from tasks),'[]'),
 'exams',coalesce((select jsonb_agg(to_jsonb(exams) order by opens_at,id) from exams),'[]')
) from actor a;
$$;

create or replace function public.teacher_earning_entries() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',e.id,'amount',e.amount_minor::text,'course',c.title,'group',g.name,'session',s.title,
    'approved',e.approved_at,'reserved',p.approved_at,'paid',p.settled_at,'payout',p.amount_minor::text,
    'adjustments',(select jsonb_agg(jsonb_build_object('at',h.recorded_at,'before',h.prior::text,'after',h.current_value::text)
      order by h.recorded_at,h.id) from finance.audit h where h.target=e.id and h.action='earning_refund_adjustment'
      and jsonb_typeof(h.prior)='number' and jsonb_typeof(h.current_value)='number')
  ) order by e.approved_at desc nulls first,e.id),'[]'::jsonb)
  from finance.earnings e join finance.agreements a on a.id=e.agreement and a.teacher=e.teacher
    join public.courses c on c.id=a.course left join public.learning_groups g on g.id=a.group_id
    left join public.class_sessions s on s.id=e.session_id and liveschool_internal.executor_for(s.id,s.teacher_id)=e.teacher
    left join finance.payouts p on p.earning=e.id
  where e.teacher=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']);
$$;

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
commit;
