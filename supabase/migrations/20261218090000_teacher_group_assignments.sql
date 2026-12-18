begin;
alter table public.course_assignments
  add column group_id uuid references public.learning_groups(id) on delete restrict,
  add column author_id uuid references public.profiles(user_id) on delete restrict,
  add constraint assignment_scope_pair check ((group_id is null) = (author_id is null));
create index teacher_assignment_scope on public.course_assignments(group_id,author_id);
create table public.assignment_review_history (
  id bigint generated always as identity primary key,
  assignment_id uuid not null,
  student_id uuid not null,
  reviewer_id uuid not null,
  previous_feedback text,
  feedback text not null,
  recorded_at timestamptz not null default now(),
  foreign key(assignment_id,student_id) references public.course_assignment_submissions(assignment_id,student_id) on delete restrict
);
alter table public.assignment_review_history enable row level security;
revoke all on public.assignment_review_history from public, anon, authenticated;
-- Existing assignment endpoints use server-only reads. Do not expose scoped rows directly.
revoke all on public.course_assignments,public.course_assignment_submissions from public,anon,authenticated;

create function public.teacher_assignment_write(p_action text,p_id uuid,p_group uuid default null,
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
revoke all on function public.teacher_assignment_write(text,uuid,uuid,uuid,text,text,date,text) from public,anon;
grant execute on function public.teacher_assignment_write(text,uuid,uuid,uuid,text,text,date,text) to authenticated;

create function liveschool_internal.check_group_submission() returns trigger language plpgsql set search_path='' security definer as $$
declare task public.course_assignments%rowtype;
begin
  select * into task from public.course_assignments where id=new.assignment_id for share;
  if task.group_id is not null then
    perform 1 from public.group_members m join public.learning_groups g on g.id=m.group_id
      where m.student_id=new.student_id and m.group_id=task.group_id and g.course_id=task.course_id and g.active for share of m,g;
    if not found or not coalesce(liveschool_internal.has_active_role(new.student_id,array['student']),false)
      then raise exception 'ineligible group submission' using errcode='42501'; end if;
  end if;
  return new;
end;
$$;
revoke all on function liveschool_internal.check_group_submission() from public,anon,authenticated;
create trigger check_group_submission before insert on public.course_assignment_submissions
  for each row execute function liveschool_internal.check_group_submission();
create or replace function public.read_lesson_progress(p_portal text)
returns table (
  course_id uuid,
  course_title text,
  student_id uuid,
  student_name text,
  completed_lessons bigint,
  total_lessons bigint,
  last_completed_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $progress$
  with actor as (
    select auth.uid() as id
    where p_portal in ('student', 'parent', 'teacher')
      and liveschool_internal.has_active_role((select auth.uid()), array[p_portal])
  ), scoped as (
    select distinct e.course_id, e.student_id, c.title, p.display_name
    from actor a
    join public.course_enrollments e on e.status = 'active'
    join public.courses c on c.id = e.course_id and c.status = 'published'
    join public.profiles p on p.user_id = e.student_id
    where liveschool_internal.has_active_role(e.student_id, array['student'])
      and (
        (p_portal = 'student' and e.student_id = a.id)
        or (p_portal = 'parent' and exists (
          select 1 from public.guardian_links g
          where g.guardian_id = a.id and g.student_id = e.student_id
        ))
        or (p_portal = 'teacher' and (
          exists (
            select 1 from public.learning_groups g
            join public.group_members m on m.group_id = g.id and m.student_id = e.student_id
            where g.course_id = c.id and g.teacher_id = a.id and g.active
          )
        ))
      )
  )
  select s.course_id, s.title, s.student_id, s.display_name,
         count(lc.lesson_id), count(l.id), max(lc.completed_at)
  from scoped s
  left join public.course_units u on u.course_id = s.course_id
  left join public.lessons l on l.unit_id = u.id
  left join public.lesson_completions lc on lc.lesson_id = l.id and lc.student_id = s.student_id
  group by s.course_id, s.student_id, s.title, s.display_name
  order by s.title, s.display_name, s.course_id, s.student_id;
$progress$;
revoke all on function public.read_lesson_progress(text) from public,anon;
grant execute on function public.read_lesson_progress(text) to authenticated;
commit;
