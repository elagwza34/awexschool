-- Baseline for full owner->admin transition test.
create schema if not exists auth;
create schema if not exists liveschool_internal;
revoke all on schema liveschool_internal from public, anon, authenticated;
create table if not exists auth.users (
  id uuid primary key,
  email text,
  created_at timestamptz default now()
);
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
create table if not exists public.owner_account_activity (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  account_id uuid,
  kind text,
  before_value text,
  after_value text,
  created_at timestamptz default now()
);
insert into public.roles values
  ('owner','المالك'),('admin','الإدارة'),('manager','مدير'),('student','طالب'),('parent','ولي');
grant usage on schema public, auth to authenticated;
grant select, insert, update, delete on public.profiles, public.account_roles to authenticated;