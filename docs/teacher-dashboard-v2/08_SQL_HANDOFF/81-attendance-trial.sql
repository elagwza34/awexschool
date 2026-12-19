begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
alter table public.session_attendance add column teacher_reviewed_at timestamptz;
create table liveschool_internal.presence(
 session_id uuid references public.class_sessions, participant uuid references public.profiles(user_id),
 event_id text not null check(length(event_id) between 1 and 256), arrival timestamptz not null, departure timestamptz not null,
 primary key(session_id,event_id),check(arrival<departure));
alter table liveschool_internal.presence enable row level security;

create table liveschool_internal.required_time(
 session_id uuid primary key references public.class_sessions, educational tstzmultirange not null,
 actor uuid not null references public.profiles(user_id),reason text not null, created timestamptz not null default clock_timestamp()
);
alter table liveschool_internal.required_time enable row level security;
revoke all on liveschool_internal.required_time from anon,public,authenticated;
create function public.document_instruction(p_session uuid,p_start timestamptz,p_end timestamptz,p_outages jsonb,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare s public.class_sessions; spans tstzmultirange; exclusions tstzmultirange;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) or
 p_start is null or p_end is null or p_start>=p_end or coalesce(length(trim(p_reason)),0) not between 1 and 500 then return false; end if;
 select * into s from public.class_sessions where id=p_session and status='completed' for update;
 if not found or liveschool_internal.executor_for(s.id,s.teacher_id)=auth.uid() or p_start<s.starts_at or p_end>s.ends_at
 or exists(select from public.session_attendance where session_id=p_session and teacher_reviewed_at is not null) then return false; end if;
 if jsonb_typeof(p_outages) is distinct from 'array' then return false; end if;
 if exists(select from jsonb_to_recordset(p_outages) x(begins timestamptz,ends timestamptz)
 where x.begins is null or x.ends is null or x.begins>=x.ends or x.begins<p_start or x.ends>p_end)
 then return false; end if;
 select range_agg(tstzrange(x.begins,x.ends)) into exclusions from jsonb_to_recordset(p_outages) x(begins timestamptz,ends timestamptz);
 spans:=tstzmultirange(tstzrange(p_start,p_end))-coalesce(exclusions,'{}'::tstzmultirange);
 if isempty(spans) then return false; end if;
 insert into liveschool_internal.required_time(session_id,educational,actor,reason) values(p_session,spans,auth.uid(),trim(p_reason)) on conflict do nothing;
 return found;
end $$;
revoke all on function public.document_instruction(uuid,timestamptz,timestamptz,jsonb,text) from anon,public;
grant execute on function public.document_instruction(uuid,timestamptz,timestamptz,jsonb,text) to authenticated;


create function liveschool_internal.connection(p_session uuid,p_user uuid) returns jsonb language sql stable security definer set search_path='' as $$
 with lesson as (
 select coalesce(t.educational,tstzmultirange(tstzrange(s.starts_at,s.ends_at))) required,a.minimum,a.grace
 from public.class_sessions s join liveschool_internal.mark_rules a on a.id=s.mark_rule
 left join liveschool_internal.required_time t on t.session_id=s.id where s.id=p_session and s.status='completed'
 ), attendance as (
 select range_agg(tstzrange(arrival,departure)) spans from liveschool_internal.presence
 where session_id=p_session and participant=p_user
 ), results as (
 select minimum,grace,lower(required) starts,(select sum(upper(w)-lower(w)) from unnest(required) w) expected,
 (select sum(upper(w)-lower(w)) from unnest(required*spans) w) duration,lower(required*spans) first_seen
 from lesson,attendance)
 select jsonb_build_object('seconds',floor(extract(epoch from duration)),'suggestion',
 case when duration is null then null when duration*100<expected*minimum then 'absent'
 when first_seen>starts+make_interval(mins=>grace) then 'late' else 'present' end,
 'reason',case when duration*100<expected*minimum then 'insufficient_duration' end) from results
$$;
create function public.teacher_session_marks(p_session uuid) returns jsonb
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
revoke all on liveschool_internal.presence,liveschool_internal.required_time from public,anon,authenticated,service_role;
revoke all on function liveschool_internal.connection(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function public.teacher_session_marks(uuid),public.document_instruction(uuid,timestamptz,timestamptz,jsonb,text) from public,anon,service_role;
grant execute on function public.teacher_session_marks(uuid) to authenticated;
do $verify$
declare f regprocedure;
begin
 if (select md5(jsonb_agg(to_jsonb(c)-'teacher_reviewed_at' order by c.session_id,c.student_id)::text) from public.session_attendance c) is distinct from '353315642d9a4d33ee886bd0c607bdc7'
 or exists(select from public.session_attendance where teacher_reviewed_at is not null) then raise exception 'Marks changed'; end if;
 foreach f in array array['public.document_instruction(uuid,timestamptz,timestamptz,jsonb,text)'::regprocedure,'public.teacher_session_marks(uuid)'::regprocedure] loop
 if not has_function_privilege('authenticated',f,'execute') or has_function_privilege('anon',f,'execute') or has_function_privilege('service_role',f,'execute') then raise exception 'Attendance grant mismatch'; end if;
 end loop;
 if exists(select from unnest(array['liveschool_internal.presence'::regclass,'liveschool_internal.required_time'::regclass]) t cross join unnest(array['anon','authenticated','service_role']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain') or has_function_privilege(r,'liveschool_internal.connection(uuid,uuid)','execute'))
 or public.teacher_session_marks(null) is not null then raise exception 'Attendance isolation mismatch'; end if;
end $verify$;
rollback;
select to_regclass('liveschool_internal.required_time') is null and to_regclass('liveschool_internal.presence') is null and not exists(select from pg_attribute where attrelid='public.session_attendance'::regclass and attname='teacher_reviewed_at') as rolled_back;
