create schema liveschool_internal;
create schema auth;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
create table public.profiles (user_id uuid primary key references auth.users(id));
create function liveschool_internal.has_active_role(p_actor uuid, p_roles text[]) returns boolean
language sql stable as $$ select p_actor = '11111111-1111-4111-8111-111111111111'::uuid and 'student' = any(p_roles) $$;

-- Record the production schedule in the fixture without running a background worker.
create schema cron;
create table cron.fixture_jobs (name text, schedule text, command text);
create function cron.schedule(text,text,text) returns bigint language sql as $$
  insert into cron.fixture_jobs values ($1,$2,$3) returning 1::bigint
$$;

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
