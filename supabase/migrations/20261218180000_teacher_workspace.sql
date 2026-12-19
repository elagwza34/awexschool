begin;

-- Weekly Cairo wall times. A change never modifies an existing booking.
create table liveschool_internal.teacher_availability (
  id uuid primary key default gen_random_uuid(),
  teacher uuid not null references auth.users(id),
  weekday smallint not null check (weekday between 0 and 6),
  start_minute integer not null check (start_minute between 0 and 1439),
  end_minute integer not null check (end_minute between 1 and 1440 and end_minute > start_minute),
  created_at timestamptz not null default now(),
  withdrawn_at timestamptz
);
alter table liveschool_internal.teacher_availability enable row level security;
revoke all on liveschool_internal.teacher_availability from public, anon, authenticated;
create index teacher_availability_active on liveschool_internal.teacher_availability(teacher,weekday) where withdrawn_at is null;

create function public.teacher_hours(p_teacher uuid default null) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'weekday',weekday,'start',start_minute,'end',end_minute)
 order by weekday,start_minute),'[]'::jsonb)
 from liveschool_internal.teacher_availability
 where teacher=coalesce(p_teacher,auth.uid()) and withdrawn_at is null
 and liveschool_internal.messaging_active(teacher,array['teacher'])
 and (teacher=auth.uid() or liveschool_internal.messaging_active(auth.uid(),array['admin']));
$$;

create function public.change_teacher_hours(p_day int,p_start int,p_end int,p_remove uuid default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 perform 1 from public.profiles where user_id=actor and status='active' for update;
 if not found or not coalesce(liveschool_internal.messaging_active(actor,array['teacher']),false) then return false; end if;
 if p_remove is not null then
   update liveschool_internal.teacher_availability set withdrawn_at=now()
   where teacher=actor and id=p_remove and withdrawn_at is null;
   return found;
 end if;
 if num_nonnulls(p_day,p_start,p_end)<>3 or p_day not between 0 and 6 or p_start<0 or p_end>1440 or p_start>=p_end
 or exists(select from liveschool_internal.teacher_availability where teacher=actor and weekday=p_day and withdrawn_at is null
   and start_minute<p_end and end_minute>p_start) then return false; end if;
 insert into liveschool_internal.teacher_availability(teacher,weekday,start_minute,end_minute)
 values(actor,p_day,p_start,p_end);
 return true;
end $$;

-- Authorship and delivery are independent. No roster, meeting URL or financial data in this projection.
create function public.teacher_workspace() returns jsonb language sql stable security definer set search_path='' as $$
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
$$;
revoke all on function public.teacher_workspace(),public.teacher_hours(uuid),public.change_teacher_hours(int,int,int,uuid) from public,anon;
grant execute on function public.teacher_workspace(),public.teacher_hours(uuid),public.change_teacher_hours(int,int,int,uuid) to authenticated;
-- Read responses only when the teacher opens the assignment. Authorship alone grants no access.
create function public.teacher_homework_responses(p_task uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_agg(jsonb_build_object('student',s.student_id,'name',p.display_name,'response',s.response,
   'feedback',s.feedback,'submitted',s.submitted_at) order by s.submitted_at,s.student_id)
 from public.course_assignments t
 join public.learning_groups g on g.id=t.group_id and g.course_id=t.course_id and g.active
 join public.course_assignment_submissions s on s.assignment_id=t.id
 join public.profiles p on p.user_id=s.student_id
 where t.id=p_task and t.archived_at is null and g.teacher_id=auth.uid()
 and liveschool_internal.messaging_active(auth.uid(),array['teacher'])
 and liveschool_internal.messaging_active(s.student_id,array['student'])
 and exists(select from public.group_members m where m.group_id=g.id and m.student_id=s.student_id)
 and exists(select from public.course_enrollments e where e.course_id=g.course_id and e.student_id=s.student_id and e.status='active');
$$;
revoke all on function public.teacher_homework_responses(uuid) from public,anon;
grant execute on function public.teacher_homework_responses(uuid) to authenticated;
-- Preserve the established writer and lock the active enrollment through feedback commit.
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
commit;
