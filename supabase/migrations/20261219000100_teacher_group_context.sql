begin;
set local lock_timeout='4s';
do $check$
begin
 if (select replace(prosrc,chr(13),'') from pg_proc where oid='public.teacher_workspace()'::regprocedure)
 is distinct from $prior$
with actor as (select auth.uid() id where liveschool_internal.messaging_active(auth.uid(),array['teacher'])),
g as (select g.id,g.name,g.course_id from public.learning_groups g join actor a on a.id=g.teacher_id where g.active),
r as (select r.id,r.name,r.status,r.starts_on,r.ends_on from public.remedial_classes r join actor a on a.id=r.teacher_id
 where r.status in ('scheduled','active','completed')),
s as (select s.id,s.title,s.starts_at,s.ends_at,s.status,coalesce(g.name,r.name) service
 from public.class_sessions s join actor a on a.id=s.teacher_id
 left join g on g.id=s.group_id left join r on r.id=s.remedial_class_id
 where num_nonnulls(g.id,r.id)=1 and num_nonnulls(s.group_id,s.remedial_class_id)=1),
tasks as (select t.id,t.title,t.due_on,g.name service from public.course_assignments t join g on g.id=t.group_id and g.course_id=t.course_id
 where t.archived_at is null),
exams as (select v.id,v.title,v.opens_at,v.closes_at,g.name service from academic.versions v join academic.exams e on e.id=v.exam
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
$prior$ then raise exception 'teacher_workspace definition differs'; end if;
 perform g.capacity,g.weekday,g.starts_at_local,g.timezone from public.learning_groups g limit 0;
end
$check$;
create or replace function public.teacher_workspace() returns jsonb language sql stable security definer set search_path='' as $$
with actor as (select auth.uid() id where liveschool_internal.messaging_active(auth.uid(),array['teacher'])),
g as (select g.id,g.name,g.course_id,c.title course_title,g.weekday,g.starts_at_local,g.timezone,g.capacity,
 (select count(*) from public.group_members m where m.group_id=g.id) member_count
 from public.learning_groups g left join public.courses c on c.id=g.course_id join actor a on a.id=g.teacher_id where g.active),
r as (select r.id,r.name,r.status,r.starts_on,r.ends_on from public.remedial_classes r join actor a on a.id=r.teacher_id
 where r.status in ('scheduled','active','completed')),
s as (select s.id,s.group_id,s.title,s.starts_at,s.ends_at,s.status,coalesce(g.name,r.name) service
 from public.class_sessions s join actor a on a.id=s.teacher_id
 left join g on g.id=s.group_id left join r on r.id=s.remedial_class_id
 where num_nonnulls(g.id,r.id)=1 and num_nonnulls(s.group_id,s.remedial_class_id)=1),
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
revoke all on function public.teacher_workspace() from public, anon;
grant execute on function public.teacher_workspace() to authenticated;
commit;
