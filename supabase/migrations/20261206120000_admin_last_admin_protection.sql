-- Last-Admin protection: prevent deleting, suspending, or demoting the last active admin.
-- Transactional, concurrency-safe (row-level BEFORE triggers).
-- Owner executes manually via Supabase SQL Editor. Historical migrations unchanged.
BEGIN;

-- Helper: count active admins excluding a given user.
create or replace function liveschool_internal.active_admin_count_excluding(p_exclude uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.account_roles ar
  join public.profiles p on p.user_id = ar.user_id
  where ar.role_code = 'admin'
    and p.status = 'active'
    and ar.user_id is distinct from p_exclude;
$$;

-- Trigger function: block demoting/removing the last active admin (account_roles DELETE).
create or replace function liveschool_internal.protect_last_admin_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role_code = 'admin'
     and liveschool_internal.active_admin_count_excluding(old.user_id) = 0 then
    raise exception 'cannot demote or remove the last active admin'
      using errcode = '23514';
  end if;
  return old;
end;
$$;

-- Trigger function: block suspending the last active admin (profiles UPDATE status->disabled).
create or replace function liveschool_internal.protect_last_admin_suspension()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'disabled' and old.status = 'active'
     and exists (select 1 from public.account_roles where user_id = old.user_id and role_code = 'admin')
     and liveschool_internal.active_admin_count_excluding(old.user_id) = 0 then
    raise exception 'cannot suspend the last active admin'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function liveschool_internal.active_admin_count_excluding(uuid) from public, anon, authenticated, service_role;
revoke all on function liveschool_internal.protect_last_admin_role() from public, anon, authenticated, service_role;
revoke all on function liveschool_internal.protect_last_admin_suspension() from public, anon, authenticated, service_role;

drop trigger if exists protect_last_admin_role on public.account_roles;
create trigger protect_last_admin_role
  before delete on public.account_roles
  for each row execute function liveschool_internal.protect_last_admin_role();

drop trigger if exists protect_last_admin_suspension on public.profiles;
create trigger protect_last_admin_suspension
  before update on public.profiles
  for each row execute function liveschool_internal.protect_last_admin_suspension();

COMMIT;