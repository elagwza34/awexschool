begin;

grant delete, update on public.course_assignments to service_role;
grant delete, update on public.course_assignment_submissions to service_role;

commit;
