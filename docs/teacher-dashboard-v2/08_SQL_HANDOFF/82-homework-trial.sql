begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $guard$ begin if not not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('publish_group_homework')) then raise exception 'Unexpected existing RPC';end if;end $guard$;
create or replace function public.teacher_assignment_write(p_action text,p_id uuid,p_group uuid default null,
  p_student uuid default null,p_title text default null,p_instructions text default null,
  p_due date default null,p_feedback text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  task public.course_assignments%rowtype;
  course uuid;
  prior text;
begin
  if actor is null or not coalesce(liveschool_internal.has_active_role(actor,array['teacher']),false)
    then return null; end if;
  perform 1 from public.profiles where user_id=actor and status='active' for share;
  if not found then return null; end if;
  if p_action='create' then
    select g.course_id into course from public.learning_groups g join public.courses c on c.id=g.course_id
      where g.id=p_group and g.teacher_id=actor and g.active and c.status='published' for share of g,c;
    if not found then return null; end if;
    insert into public.course_assignments(group_id,author_id,course_id,title,instructions,due_on)
      values(p_group,actor,course,trim(p_title),trim(p_instructions),p_due) returning id into p_id;
    return p_id;
  end if;
  select * into task from public.course_assignments where id=p_id for update;
  if not found then return null; end if;
  if p_action='review' then
    if task.archived_at is not null then return null; end if;
    if task.group_id is not null then
      perform 1 from public.course_enrollments e where e.course_id=task.course_id
        and e.student_id=p_student and e.status='active' for share;
      if not found then return null; end if;
    end if;
    if p_feedback is null or length(trim(p_feedback)) not between 1 and 5000
      or not coalesce(liveschool_internal.has_active_role(p_student,array['student']),false) then return null; end if;
    perform 1 from public.learning_groups g join public.group_members m on m.group_id=g.id
      join public.courses c on c.id=g.course_id join public.profiles s on s.user_id=m.student_id
      where g.teacher_id=actor and g.active and g.course_id=task.course_id and c.status='published'
        and (task.group_id is null or task.group_id=g.id) and m.student_id=p_student and s.status='active'
      for share of g,m,c,s;
    if not found then return null; end if;
    select feedback into prior from public.course_assignment_submissions
      where assignment_id=p_id and student_id=p_student for update;
    if not found then return null; end if;
    insert into public.assignment_review_history(assignment_id,student_id,reviewer_id,previous_feedback,feedback)
      values(p_id,p_student,actor,prior,trim(p_feedback));
    update public.course_assignment_submissions set feedback=trim(p_feedback)
      where assignment_id=p_id and student_id=p_student;
    return p_id;
  end if;
  if task.author_id is distinct from actor then return null; end if;
  perform 1 from public.learning_groups g join public.courses c on c.id=g.course_id
    where g.id=task.group_id and g.teacher_id=actor and g.active and g.course_id=task.course_id
      and c.status='published' for share of g,c;
  if not found then return null; end if;
  if p_action='archive' or p_action='restore' then
    update public.course_assignments set archived_at=case when p_action='archive' then now() end where id=p_id;
  elsif exists(select from public.course_assignment_submissions where assignment_id=p_id) then return null;
  elsif p_action='edit' and task.archived_at is null then
    update public.course_assignments set title=trim(p_title),instructions=trim(p_instructions),due_on=p_due where id=p_id;
  elsif p_action='delete' then
    delete from public.course_assignments where id=p_id;
  else return null;
  end if;
  return p_id;
end;
$$;
alter table public.course_assignments add column allow_late boolean not null default false;
create function public.publish_group_homework(p_group uuid,p_title text,p_instructions text,p_due date,p_late boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid;
begin
 if p_due is null or p_due<(clock_timestamp() at time zone 'Africa/Cairo')::date or p_late is null or
 coalesce(length(trim(p_title)),0) not between 3 and 120 or coalesce(length(trim(p_instructions)),0) not between 1 and 5000 then return null; end if;
 k:=public.teacher_assignment_write('create',null,p_group,null,p_title,p_instructions,p_due,null);
 if k is not null and p_late then
 update public.course_assignments set allow_late=true where id=k and author_id=auth.uid() and group_id=p_group;
 if not found then raise exception 'scope_changed'; end if;
 end if;
 return k;
end $$;
create function liveschool_internal.check_submission_time() returns trigger language plpgsql security definer set search_path='' as $$
declare task public.course_assignments;
begin
 if tg_op='UPDATE' and (new.assignment_id<>old.assignment_id or new.student_id<>old.student_id)
 then raise exception 'submission_scope_changed' using errcode='42501'; end if;
 select * into strict task from public.course_assignments where id=new.assignment_id for share;
 if task.group_id is null then return new; end if;
 if tg_op='UPDATE' and new.response is not distinct from old.response then new.submitted_at:=old.submitted_at; return new; end if;
 new.submitted_at:=clock_timestamp();
 if task.archived_at is not null or (not task.allow_late and task.due_on<(new.submitted_at at time zone 'Africa/Cairo')::date)
 then raise exception 'assignment_closed' using errcode='42501'; end if;
 return new;
end $$;
create trigger guard_submission_time before insert or update of response,submitted_at,student_id,assignment_id
 on public.course_assignment_submissions for each row execute function liveschool_internal.check_submission_time();
revoke all on function liveschool_internal.check_submission_time(),public.publish_group_homework(uuid,text,text,date,boolean) from public,anon,authenticated;
grant execute on function public.publish_group_homework(uuid,text,text,date,boolean) to authenticated;
revoke all on function liveschool_internal.check_submission_time() from service_role;

revoke all on function public.publish_group_homework(p_group uuid, p_title text, p_instructions text, p_due date, p_late boolean) from public,anon,service_role;
grant execute on function public.publish_group_homework(p_group uuid, p_title text, p_instructions text, p_due date, p_late boolean) to authenticated;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('publish_group_homework','public.publish_group_homework(p_group uuid, p_title text, p_instructions text, p_due date, p_late boolean) -> uuid','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 
 if (select md5(jsonb_agg(to_jsonb(c)-'allow_late' order by c.id)::text) from public.course_assignments c) is distinct from '82993c109c5048852c1b51b676f47c0d' or (select count(*) from public.course_assignment_submissions)<>1 or exists(select from public.course_assignments where group_id is not null) then raise exception 'Homework state changed';end if;
end $verify$;
rollback;
select not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('publish_group_homework')) as rolled_back;
