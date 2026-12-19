-- Minimal baseline for account lifecycle contract tests.
create schema if not exists auth;
create schema if not exists liveschool_internal;
revoke all on schema liveschool_internal from public, anon, authenticated;

do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
do $$ begin create role service_role; exception when duplicate_object then null; end $$;

create table if not exists auth.users (
  id uuid primary key,
  email text,
  email_confirmed_at timestamptz default now(),
  banned_until timestamptz,
  deleted_at timestamptz,
  created_at timestamptz default now()
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  status text not null default 'active'
);

create table if not exists public.roles (
  role_code text primary key,
  label text
);

create table if not exists public.account_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role_code text not null references public.roles(role_code),
  primary key (user_id, role_code)
);

-- RESTRICT dependent that must block permanent deletion (attendance history).
create table if not exists public.attendance_records (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(user_id) on delete restrict
);

insert into public.roles values
  ('admin','الإدارة'),('student','طالب')
on conflict (role_code) do nothing;

grant usage on schema public, auth to authenticated;
grant select, insert, update, delete on public.profiles, public.account_roles to authenticated;
grant select on public.attendance_records to authenticated;