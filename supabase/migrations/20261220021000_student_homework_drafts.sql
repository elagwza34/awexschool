begin;
set local lock_timeout='2s';
set local statement_timeout='10s';
create table liveschool_internal.student_homework_drafts (
  assignment_id uuid not null,
  student_id uuid not null,
  answer text not null check (char_length(answer)<=10000),
  revision integer not null check (revision>0),
  edited_at timestamptz not null default statement_timestamp(),
  primary key (student_id,assignment_id)
);
alter table liveschool_internal.student_homework_drafts enable row level security;
revoke all on liveschool_internal.student_homework_drafts from public,anon,authenticated,service_role;

create function public.student_homework_draft(p_assignment uuid,p_answer text,p_revision integer)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  actor uuid:=auth.uid();
  current_draft liveschool_internal.student_homework_drafts%rowtype;
begin
  if actor is null or not liveschool_internal.has_active_role(actor,array['student']) then return null; end if;
  if not exists(
    select 1 from public.course_assignments a
    join public.course_enrollments e on e.student_id=actor and e.course_id=a.course_id and e.status='active'
    where a.id=p_assignment and a.archived_at is null
      and public.finance_learning_access(a.course_id)
      and (a.allow_late or a.due_on is null or a.due_on >= (statement_timestamp() at time zone 'Africa/Cairo')::date)
      and (a.group_id is null or exists (
        select 1 from public.group_members m join public.learning_groups g on g.id=m.group_id
        where m.student_id=actor and m.group_id=a.group_id and g.active and g.course_id=a.course_id
          and m.enrolled_at<=statement_timestamp()
      ))
  ) or exists(select 1 from public.course_assignment_submissions s where s.assignment_id=p_assignment and s.student_id=actor)
    then return null; end if;
  if p_answer is null then
    select * into current_draft from liveschool_internal.student_homework_drafts
    where assignment_id=p_assignment and student_id=actor;
  elsif char_length(p_answer)>10000 or p_revision is null or p_revision<0 then
    return null;
  elsif p_revision=0 then
    insert into liveschool_internal.student_homework_drafts(assignment_id,student_id,answer,revision)
    values(p_assignment,actor,p_answer,1) on conflict do nothing returning * into current_draft;
    if not found then return null; end if;
  else
    update liveschool_internal.student_homework_drafts set answer=p_answer,revision=revision+1,edited_at=statement_timestamp()
    where assignment_id=p_assignment and student_id=actor and revision=p_revision returning * into current_draft;
    if not found then return null; end if;
  end if;
  return jsonb_build_object('answer',coalesce(current_draft.answer,''),'revision',coalesce(current_draft.revision,0));
end $$;
revoke all on function public.student_homework_draft(uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.student_homework_draft(uuid,text,integer) to authenticated;
commit;
