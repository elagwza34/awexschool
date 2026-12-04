create schema liveschool_internal;

create table public.subjects (id text primary key);
create table public.grades (id text primary key);
create table public.teacher_applications (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  full_name text not null,
  subject_id text not null references public.subjects,
  details jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  requester_id uuid,
  email_verified_at timestamptz,
  teacher_user_id uuid
);
create unique index teacher_applications_one_pending_per_subject
  on public.teacher_applications (lower(email), subject_id) where status = 'pending';
alter table public.teacher_applications enable row level security;
grant select on public.teacher_applications to authenticated;

create table public.teacher_intake_rate_limits (
  scope text not null check (scope in ('submit', 'track')),
  subject_key text not null check (subject_key in ('user', 'ip') or subject_key like 'user:%' or subject_key like 'ip:%'),
  window_started_at timestamptz not null,
  attempt_count integer not null check (attempt_count > 0),
  primary key (scope, subject_key)
);
alter table public.teacher_intake_rate_limits enable row level security;

insert into public.subjects values ('math'), ('science'), ('english'), ('arabic'), ('history'), ('art');
insert into public.grades values ('primary-1');
