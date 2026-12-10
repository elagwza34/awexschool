create role anon;
create role authenticated;
create role service_role;
create schema liveschool_internal;

create table public.course_assignments (
  id integer primary key
);
create table public.course_assignment_submissions (
  assignment_id integer not null references public.course_assignments(id) on delete restrict,
  student_id integer not null,
  feedback text,
  primary key (assignment_id, student_id)
);
grant select on public.course_assignments to service_role;
grant select, insert on public.course_assignment_submissions to service_role;
grant update (feedback) on public.course_assignment_submissions to service_role;
