begin;
set local lock_timeout='4s';
create table liveschool_internal.mark_rules(
 id bigint generated always as identity primary key, minimum integer not null check(minimum between 1 and 100),
 grace integer not null check(grace between 0 and 1440), hours integer not null check(hours between 1 and 720),
 actor uuid, created_at timestamptz not null default clock_timestamp());
insert into liveschool_internal.mark_rules(minimum,grace,hours) values(75,15,24);
create function liveschool_internal.latest_rule() returns bigint language sql stable security definer set search_path='' as $$
 select max(id) from liveschool_internal.mark_rules
$$;
alter table public.class_sessions add column mark_rule bigint not null default liveschool_internal.latest_rule() references liveschool_internal.mark_rules;
create function public.attendance_rules(p_min integer default null,p_grace integer default null,p_hours integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(liveschool_internal.has_active_role(auth.uid(),array['admin']),false) then return null; end if;
 if num_nonnulls(p_min,p_grace,p_hours)>0 then
 insert into liveschool_internal.mark_rules(minimum,grace,hours,actor) values(p_min,p_grace,p_hours,auth.uid());
 end if;
 return (select jsonb_build_object('minimum',minimum,'grace',grace,'hours',hours) from liveschool_internal.mark_rules order by id desc limit 1);
end $$;
create table liveschool_internal.presence(
 session_id uuid references public.class_sessions, participant uuid references public.profiles(user_id),
 event_id text not null check(length(event_id) between 1 and 256), arrival timestamptz not null, departure timestamptz not null,
 primary key(session_id,event_id),check(arrival<departure));
alter table liveschool_internal.presence enable row level security;
alter table liveschool_internal.mark_rules enable row level security;
revoke all on liveschool_internal.presence,liveschool_internal.mark_rules from public,anon,authenticated;
-- Service importer must authenticate provider and resolve a verified participant identity first.
create function public.import_presence(p_provider text,p_remote text,p_event text,p_user uuid,p_in timestamptz,p_out timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 insert into liveschool_internal.presence
 select s.id,p_user,p_event,p_in,p_out from liveschool_internal.session_sync j join public.class_sessions s on s.id=j.session_id
 where j.provider=p_provider and j.remote_id=p_remote and j.state='done' and s.status<>'cancelled'
 and p_in<s.ends_at and p_out>s.starts_at and p_out<=clock_timestamp()
 and (p_user=s.teacher_id or exists(select from public.session_roster_entries r where r.session_id=s.id and r.student_id=p_user and (r.enrolled_at is null or r.enrolled_at<=s.starts_at)))
 on conflict do nothing;
 return found;
end $$;
revoke all on function public.import_presence(text,text,text,uuid,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.import_presence(text,text,text,uuid,timestamptz,timestamptz) to service_role;
create function liveschool_internal.connection(p_session uuid,p_user uuid) returns jsonb language sql stable security definer set search_path='' as $$
 with windows as (
 select range_agg(tstzrange(arrival,departure)*tstzrange(s.starts_at,s.ends_at)) spans
 from liveschool_internal.presence e join public.class_sessions s on s.id=e.session_id
 where s.id=p_session and e.participant=p_user and s.status='completed'
 ), summary as (select min(lower(w)) first_seen,sum(upper(w)-lower(w)) duration from windows,unnest(spans) w)
 select jsonb_build_object('seconds',floor(extract(epoch from duration)),'suggestion',
 case when duration*100 >= (s.ends_at-s.starts_at)*a.minimum then
 case when first_seen>s.starts_at+make_interval(mins=>a.grace) then 'late' else 'present' end end)
 from summary,public.class_sessions s join liveschool_internal.mark_rules a on a.id=s.mark_rule where s.id=p_session
$$;
revoke all on function liveschool_internal.connection(uuid,uuid) from public,anon,authenticated;
create or replace function public.teacher_session_marks(p_session uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_agg(jsonb_build_object('student',r.student_id,'name',r.display_name,'status',m.status,
 'connection',liveschool_internal.connection(s.id,r.student_id),'reviewed',m.teacher_reviewed_at,'open',now()<s.ends_at+(select make_interval(hours=>hours) from liveschool_internal.mark_rules where id=s.mark_rule)) order by r.display_name,r.student_id)
 from public.class_sessions s join public.session_roster_entries r on r.session_id=s.id
 left join public.session_attendance m on m.session_id=s.id and m.student_id=r.student_id
 where (r.enrolled_at is null or r.enrolled_at<=s.starts_at) and s.id=p_session and s.teacher_id=auth.uid() and s.status='completed' and s.ends_at<=now()
 and liveschool_internal.has_active_role(auth.uid(),array['teacher'])
 and exists(select from public.session_roster_snapshots where session_id=s.id)
 and (exists(select from public.learning_groups g where g.id=s.group_id and g.teacher_id=auth.uid() and g.active)
 or exists(select from public.remedial_classes c where c.id=s.remedial_class_id and c.teacher_id=auth.uid() and c.status in ('active','completed')));
$$;
-- Keep the existing writer and its roster validation behind the reviewed operation.
revoke execute on function public.record_session_attendance(uuid,uuid,text) from public,anon,authenticated;
create or replace function public.teacher_review_mark(p_session uuid,p_student uuid,p_status text,p_previous text,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare s public.class_sessions; m public.session_attendance; stamp timestamptz;
begin
 perform 1 from public.profiles where user_id=auth.uid() and status='active' for update;
 if not found or not coalesce(liveschool_internal.has_active_role(auth.uid(),array['teacher']),false)
   or p_status is null or p_status not in ('present','late','absent') then return false; end if;
 select * into s from public.class_sessions where id=p_session and teacher_id=auth.uid() and status='completed' and ends_at<=now() for update;
 if not found or public.teacher_session_marks(p_session) is null then return false; end if;
 select * into m from public.session_attendance where session_id=p_session and student_id=p_student for update;
 if not exists(select from public.session_roster_entries where session_id=s.id and student_id=p_student and (enrolled_at is null or enrolled_at<=s.starts_at)) then return false; end if;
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


create function liveschool_internal.lock_session_earning() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.session_id is not null then
 perform 1 from public.class_sessions where id=new.session_id for update;
 if exists(select from public.teacher_earnings where session_id=new.session_id)
 or exists(select from finance.earnings where session_id=new.session_id and teacher<>new.teacher)
 then raise exception 'session already booked' using errcode='23505'; end if;
 end if;
 return new;
end $$;
create trigger check_session_payee before insert on finance.earnings for each row execute function liveschool_internal.lock_session_earning();
create table finance.execution_confirmations(
 session_id uuid primary key references public.class_sessions, teacher uuid not null,
 confirmed_at timestamptz not null default clock_timestamp(), earning uuid unique references finance.earnings,
 outcome text not null check(outcome in ('agreement','review','approved')));
alter table finance.execution_confirmations enable row level security;
revoke all on finance.execution_confirmations from public,anon,authenticated;
create trigger immutable_confirmation before update or delete on finance.execution_confirmations for each row execute function finance.immutable();

create function public.confirm_execution(p_session uuid) returns text language plpgsql security definer set search_path='' as $$
declare s public.class_sessions; a finance.agreements; c uuid; key uuid; result text; eligible boolean; actor uuid:=auth.uid();
begin
 perform 1 from public.profiles where user_id=actor and status='active' for update;
 if not found or not coalesce(liveschool_internal.has_active_role(actor,array['teacher']),false) then return null; end if;
 select * into s from public.class_sessions where id=p_session and teacher_id=actor and status='completed'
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
revoke all on function public.confirm_execution(uuid),public.attendance_rules(integer,integer,integer) from public,anon;
grant execute on function public.confirm_execution(uuid),public.attendance_rules(integer,integer,integer) to authenticated;
commit;
