create schema liveschool_internal;
create schema auth;
create table auth.users (
  id uuid primary key, email text not null unique, email_confirmed_at timestamptz,
  raw_user_meta_data jsonb, raw_app_meta_data jsonb
);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table public.profiles (user_id uuid primary key references auth.users(id), display_name text, status text);
create table public.account_roles (user_id uuid references public.profiles(user_id), role_code text,
  primary key (user_id, role_code));
create function liveschool_internal.has_active_role(p_actor uuid, p_roles text[]) returns boolean
language sql stable as $$
  select exists (select 1 from public.account_roles r join public.profiles p using (user_id)
    where r.user_id = p_actor and r.role_code = any(p_roles) and p.status = 'active')
$$;
create table public.teacher_profiles (
  user_id uuid primary key references public.profiles(user_id), subject_id text, full_name text,
  qualification text, experience_years smallint, bio text, portrait_path text, onboarding_details jsonb
);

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
