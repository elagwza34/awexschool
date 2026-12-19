alter table public.learning_groups
  add column capacity integer not null default 1,
  add column fee_minor bigint not null default 0;
alter table public.group_members add primary key (group_id, student_id);
create table public.group_join_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.learning_groups,
  student_id uuid not null references public.profiles,
  fee_minor bigint not null,
  status text not null default 'reserved',
  expires_at timestamptz not null,
  reviewed_by uuid,
  reviewed_at timestamptz
);
create unique index group_join_requests_open_idx
  on public.group_join_requests(group_id, student_id) where status in ('reserved', 'paid');

\ir ../../supabase/migrations/20261208130000_learning_group_seats.sql
alter table public.learning_groups add column weekday int, add column starts_at_local time, add column timezone text;

