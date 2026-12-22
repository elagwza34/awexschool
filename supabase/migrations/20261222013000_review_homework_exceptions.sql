begin;
set local lock_timeout='3s';
set local statement_timeout='25s';
create table liveschool_internal.homework_exceptions(
 id uuid primary key default gen_random_uuid(),task uuid not null references public.course_assignments,
 student uuid not null,actor uuid not null,teacher uuid not null,group_id uuid not null,
 body text not null check(length(btrim(body)) between 3 and 500),submitted timestamptz,original_due date not null,
 opened timestamptz not null default clock_timestamp(),decision boolean,reply text,reviewed timestamptz,until_day date
);
create unique index homework_exception_pending on liveschool_internal.homework_exceptions(task,student) where decision is null;
create index homework_exception_approved on liveschool_internal.homework_exceptions(student,task) where decision;
alter table liveschool_internal.homework_exceptions enable row level security;
revoke all on liveschool_internal.homework_exceptions from public,anon,authenticated,service_role;

create function liveschool_internal.homework_scope(k uuid,u uuid,teacher_id uuid,gid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select liveschool_internal.messaging_active(u,array['student']) and liveschool_internal.messaging_active($3,array['teacher'])
 and exists(select from public.course_assignments a join public.learning_groups g on g.id=a.group_id
 join public.group_members m on m.group_id=g.id and m.student_id=u
 join public.course_enrollments e on e.student_id=u and e.course_id=a.course_id and e.status='active'
 where a.id=k and g.id=gid and g.active and g.course_id=a.course_id and g.teacher_id=$3 and a.author_id=$3
 and a.archived_at is null and a.due_on>=(m.enrolled_at at time zone 'Africa/Cairo')::date
 and finance.access_allowed(u,a.course_id,g.id))
$$;

create function liveschool_internal.extended_homework_day(k uuid,u uuid) returns date
language sql stable security definer set search_path='' as $$
 select max(e.until_day) from liveschool_internal.homework_exceptions e
 join public.course_assignments a on a.id=e.task and a.due_on=e.original_due
 where e.task=k and e.student=u and e.decision
 and liveschool_internal.homework_scope(k,u,e.teacher,e.group_id)
$$;
create function public.homework_exception_list(p_student uuid) returns table(
 id uuid,task uuid,title text,learner text,body text,decision boolean,reply text,until_day date,submitted boolean,due date)
language sql stable security definer set search_path='' as $$
 select e.id,e.task,a.title::text,p.display_name::text,e.body,e.decision,e.reply,e.until_day,e.submitted is not null,e.original_due
 from liveschool_internal.homework_exceptions e join public.course_assignments a on a.id=e.task
 join public.profiles p on p.user_id=e.student
 where liveschool_internal.homework_scope(e.task,e.student,e.teacher,e.group_id)
 and ((p_student is null and e.teacher=auth.uid() and e.decision is null)
 or (p_student=e.student and (auth.uid()=p_student or (e.actor=auth.uid()
 and liveschool_internal.scoped_family('requests,assessments',auth.uid(),p_student)))))
 order by e.opened desc
$$;
create function public.request_homework_exception(p_task uuid,p_student uuid,p_body text) returns boolean
language plpgsql security definer set search_path='' as $$
declare a public.course_assignments; k uuid; stamp timestamptz;
begin
 if auth.uid() is null or coalesce(length(btrim(p_body)),0) not between 3 and 500 then return false;end if;
 if auth.uid()<>p_student then
   perform 1 from public.guardian_links where guardian_id=auth.uid() and student_id=p_student for share;
   if not found or liveschool_internal.scoped_family('requests,assessments',auth.uid(),p_student) is not true then return false;end if;
 end if;
 select * into a from public.course_assignments where id=p_task for share;
 if not found or a.due_on is null or a.allow_late or a.author_id=auth.uid()
 or liveschool_internal.homework_scope(p_task,p_student,a.author_id,a.group_id) is not true then return false;end if;
 select submitted_at into stamp from public.course_assignment_submissions where assignment_id=p_task and student_id=p_student;
 insert into liveschool_internal.homework_exceptions(task,student,actor,teacher,group_id,body,submitted,original_due)
 values(p_task,p_student,auth.uid(),a.author_id,a.group_id,btrim(p_body),stamp,a.due_on) on conflict do nothing returning id into k;
 if k is null then return false;end if;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 values(a.author_id,'homework_exception',k::text,p_task);
 return true;
end $$;
create function public.review_homework_exception(p_id uuid,p_accept boolean,p_until date,p_reply text) returns boolean
language plpgsql security definer set search_path='' as $$
declare e liveschool_internal.homework_exceptions; stamp timestamptz;
begin
 select * into e from liveschool_internal.homework_exceptions where id=p_id and teacher=auth.uid() and decision is null for update;
 if not found or p_accept is null or coalesce(length(btrim(p_reply)),0) not between 3 and 500
 or auth.uid() in(e.student,e.actor) or liveschool_internal.homework_scope(e.task,e.student,e.teacher,e.group_id) is not true then return false;end if;
 if e.actor<>e.student then
   perform 1 from public.guardian_links where guardian_id=e.actor and student_id=e.student for share;
   if not found or liveschool_internal.scoped_family('requests,assessments',e.actor,e.student) is not true then return false;end if;
 end if;
 if p_accept then
   perform 1 from public.course_assignments where id=e.task and due_on=e.original_due and not allow_late for share;
   if not found or p_until is null or not isfinite(p_until)
   or p_until<=greatest(e.original_due,liveschool_internal.extended_homework_day(e.task,e.student))
   or p_until<(clock_timestamp() at time zone 'Africa/Cairo')::date then return false;end if;
   select submitted_at into stamp from public.course_assignment_submissions where assignment_id=e.task and student_id=e.student for update;
   if stamp is distinct from e.submitted then return false;end if;
   if stamp is not null and public.permit_revision(e.task,e.student,stamp) is not true then return false;end if;
 end if;
 update liveschool_internal.homework_exceptions set decision=p_accept,reply=btrim(p_reply),reviewed=clock_timestamp(),
 until_day=case when p_accept then p_until end where id=p_id;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select distinct recipient,'homework_exception_reply',p_id::text,e.task from unnest(array[e.student,e.actor]) recipient;
 return true;
end $$;
create function liveschool_internal.withdraw_homework_exception() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update liveschool_internal.homework_exceptions set decision=false,reviewed=clock_timestamp(),reply='انتهى تفويض مقدم الطلب'
 where actor=old.guardian_id and student=old.student_id and decision is null
 and (tg_op='DELETE' or liveschool_internal.scoped_family('requests,assessments',old.guardian_id,old.student_id) is not true);
 return null;
end $$;
create trigger withdraw_homework_exception after delete or update of guardian_access on public.guardian_links
 for each row execute function liveschool_internal.withdraw_homework_exception();
revoke all on function liveschool_internal.withdraw_homework_exception(),liveschool_internal.extended_homework_day(uuid,uuid),
 liveschool_internal.homework_scope(uuid,uuid,uuid,uuid),public.homework_exception_list(uuid),
 public.request_homework_exception(uuid,uuid,text),public.review_homework_exception(uuid,boolean,date,text)
 from public,anon,authenticated,service_role;
grant execute on function public.homework_exception_list(uuid),public.request_homework_exception(uuid,uuid,text),
 public.review_homework_exception(uuid,boolean,date,text) to authenticated;

-- Keep the original archive checks, submission identity, late policy and revision tokens.
do $change$
declare r record; body text; h text;
begin
 for r in select * from (values
 ('check_submission_time','3e88c730a12b8848a7b683198f9cb525','task.due_on<','greatest(task.due_on,liveschool_internal.extended_homework_day(new.assignment_id,new.student_id))<'),
 ('student_homework_draft','c373419643a3f3fa5f4200a9014664ed','a.due_on >=','greatest(a.due_on,liveschool_internal.extended_homework_day(p_assignment,actor)) >='),
 ('replace_homework','1e8a5e0e677a596f2d6df549c074637e','due_on>=','greatest(due_on,liveschool_internal.extended_homework_day(p_task,u))>=')
 ) z(name,expected,needle,substitution) loop
  select pg_get_functiondef(oid),md5(replace(prosrc,chr(13),'')) into strict body,h from pg_proc
   where pronamespace in ('public'::regnamespace,'liveschool_internal'::regnamespace) and proname=r.name;
  if h<>r.expected or position(r.needle in body)=0 then raise exception 'homework drift %',r.name;end if;
  execute replace(body,r.needle,r.substitution);
 end loop;
end $change$;
notify pgrst,'reload schema';
commit;
