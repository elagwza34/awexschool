begin;
set local lock_timeout='4s';
set local statement_timeout='20s';
lock table public.class_sessions in access exclusive mode;
do $pre$
begin
 if (select md5(jsonb_agg(to_jsonb(c) order by c.id)::text) from public.class_sessions c) is distinct from 'fce8b11a86e95875576c2636ffb68bf2'
 or (select md5(prosrc) from pg_proc where oid='public.teacher_work_summary()'::regprocedure) is distinct from '8e63d85d30f0ad653b941a5ca8a63ddc'
 or exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('teacher_workspace','attendance_rules'))
 then raise exception 'Session inputs changed'; end if;
end $pre$;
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
alter table liveschool_internal.mark_rules enable row level security;
create table finance.execution_confirmations(
 session_id uuid primary key references public.class_sessions, teacher uuid not null,
 confirmed_at timestamptz not null default clock_timestamp(), earning uuid unique references finance.earnings,
 outcome text not null check(outcome in ('agreement','review','approved')));
alter table finance.execution_confirmations enable row level security;
revoke all on finance.execution_confirmations from public,anon,authenticated;
create trigger immutable_confirmation before update or delete on finance.execution_confirmations for each row execute function finance.immutable();

create table liveschool_internal.session_requests(
 id uuid primary key default gen_random_uuid(),session_id uuid not null references public.class_sessions,
 teacher uuid not null,kind text not null check(kind in ('cancel','change','absence','emergency')),
 reason text not null,scheduled timestamptz not null,created_at timestamptz not null default clock_timestamp(),
 decision text check(decision in ('cancel','reject','refer','substitute','reschedule')),reviewer uuid,reply text,reviewed_at timestamptz,replacement uuid references public.profiles(user_id),new_start timestamptz);
create unique index one_pending_session_request on liveschool_internal.session_requests(session_id) where reviewed_at is null;
alter table liveschool_internal.session_requests enable row level security;
revoke all on liveschool_internal.session_requests from public,anon,authenticated;
create unique index single_session_substitute on liveschool_internal.session_requests(session_id) where replacement is not null;
create index teacher_replacement_schedule on liveschool_internal.session_requests(replacement,session_id) where replacement is not null;

create function liveschool_internal.executor_for(p_session uuid,p_original uuid) returns uuid
language sql stable security definer set search_path='' as $$
 select coalesce((select replacement from liveschool_internal.session_requests
 where session_id=p_session and teacher=p_original and decision='substitute'),p_original)
$$;
create function public.teacher_workspace() returns jsonb language sql stable security definer set search_path='' as $$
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
revoke all on liveschool_internal.mark_rules,finance.execution_confirmations,liveschool_internal.session_requests from public,anon,authenticated,service_role;
revoke all on sequence liveschool_internal.mark_rules_id_seq from public,anon,authenticated,service_role;
revoke all on function liveschool_internal.latest_rule(),liveschool_internal.executor_for(uuid,uuid),public.teacher_workspace(),public.attendance_rules(int,int,int) from public,anon,authenticated,service_role;
grant execute on function public.teacher_workspace(),public.attendance_rules(int,int,int) to authenticated;
do $check$
declare f regprocedure;
begin
 if (select md5(jsonb_agg(to_jsonb(c)-'mark_rule' order by c.id)::text) from public.class_sessions c) is distinct from 'fce8b11a86e95875576c2636ffb68bf2'
 or exists(select from public.class_sessions c where c.mark_rule<>liveschool_internal.latest_rule())
 or not exists(select from liveschool_internal.mark_rules where minimum=75 and grace=15 and hours=24)
 then raise exception 'Session integrity mismatch'; end if;
 foreach f in array array['public.teacher_workspace()'::regprocedure,'public.attendance_rules(int,int,int)'::regprocedure] loop
 if not has_function_privilege('authenticated',f,'execute') or has_function_privilege('anon',f,'execute') or has_function_privilege('service_role',f,'execute') or not (select prosecdef and prorettype='jsonb'::regtype from pg_proc where oid=f)
 then raise exception 'Function grant mismatch'; end if;
 end loop;
 if exists(select from unnest(array['liveschool_internal.mark_rules'::regclass,'finance.execution_confirmations'::regclass,'liveschool_internal.session_requests'::regclass]) t cross join unnest(array['anon','authenticated','service_role']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain'))
 then raise exception 'Table access mismatch'; end if;
 if auth.uid() is not null or public.teacher_workspace() is not null or public.attendance_rules() is not null then raise exception 'Unexpected access'; end if;
end $check$;
rollback;
select to_regprocedure('public.teacher_workspace()') is null and to_regclass('liveschool_internal.mark_rules') is null and not exists(select from pg_attribute where attrelid='public.class_sessions'::regclass and attname='mark_rule') as rolled_back;
