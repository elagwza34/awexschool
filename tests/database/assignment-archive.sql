begin;

insert into public.course_assignments (id) values (1), (2);
set local role service_role;
insert into public.course_assignment_submissions (assignment_id, student_id) values (1, 1);
update public.course_assignments set archived_at = now() where id = 1;
update public.course_assignment_submissions set feedback = 'historical feedback' where assignment_id = 1;

do $$
begin
  if not exists (select from public.course_assignment_submissions where feedback = 'historical feedback') then
    raise exception 'Historical feedback was lost';
  end if;
  begin
    insert into public.course_assignment_submissions (assignment_id, student_id) values (1, 2);
    raise exception 'Archived assignment accepted a submission';
  exception when check_violation then
    if sqlerrm <> 'assignment_archived' then raise; end if;
  end;
  if has_table_privilege('service_role', 'public.course_assignment_submissions', 'DELETE')
      or has_column_privilege('service_role', 'public.course_assignment_submissions', 'assignment_id', 'UPDATE')
      or has_table_privilege('authenticated', 'public.course_assignment_submissions', 'INSERT') then
    raise exception 'Unexpected submission write privileges';
  end if;
end;
$$;

update public.course_assignments set archived_at = null where id = 1;
insert into public.course_assignment_submissions (assignment_id, student_id) values (1, 2);
rollback;
