begin;

create function liveschool_internal.guard_assignment_submission_archive()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  archived timestamptz;
begin
  select assignment.archived_at into archived
    from public.course_assignments as assignment
    where assignment.id = new.assignment_id
    for share;

  if archived is not null then
    raise exception using errcode = '23514', message = 'assignment_archived';
  end if;
  return new;
end;
$$;

revoke all on function liveschool_internal.guard_assignment_submission_archive() from public, anon, authenticated, service_role;

create trigger guard_assignment_submission_archive
before insert or update of assignment_id on public.course_assignment_submissions
for each row execute function liveschool_internal.guard_assignment_submission_archive();

revoke delete, update on public.course_assignment_submissions from service_role;
grant update (feedback) on public.course_assignment_submissions to service_role;

commit;
