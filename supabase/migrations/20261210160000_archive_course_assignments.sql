begin;

alter table public.course_assignments
  add column if not exists archived_at timestamptz;

create index if not exists course_assignments_archived_at_idx
  on public.course_assignments (archived_at);

grant select, update (archived_at) on public.course_assignments to service_role;

commit;
