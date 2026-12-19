begin;
set local lock_timeout = '5s';

-- Supplement the existing lifecycle guards using their shared transaction lock.
create or replace function liveschool_internal.protect_last_admin_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'profiles' and not exists (
    select 1 from public.account_roles where user_id=old.user_id and role_code='admin'
  ) then
    if tg_op='DELETE' then return old; end if;
    return new;
  end if;
  -- A transaction-wide snapshot cannot observe a preceding writer after waiting.
  if pg_catalog.current_setting('transaction_isolation') not in ('read committed','read uncommitted') then
    raise exception 'administrator lifecycle requires read committed' using errcode='40001';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('liveschool:last_admin_guard')::bigint);
  if not exists (
    select 1 from public.account_roles r
    join public.profiles p on p.user_id=r.user_id
    join auth.users u on u.id=r.user_id
    where r.role_code='admin' and r.user_id<>old.user_id and p.status='active'
      and u.email_confirmed_at is not null and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=pg_catalog.statement_timestamp())
  ) then
    raise exception 'cannot remove the last available admin' using errcode='23514';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function liveschool_internal.protect_last_admin_update()
  from public, anon, authenticated, service_role;

drop trigger if exists protect_last_admin_update on public.account_roles;
create trigger protect_last_admin_update before update on public.account_roles
  for each row when (old.role_code = 'admin' and
    (new.role_code is distinct from old.role_code or new.user_id is distinct from old.user_id))
  execute function liveschool_internal.protect_last_admin_update();
drop trigger if exists protect_last_admin_eligible_delete on public.account_roles;
create trigger protect_last_admin_eligible_delete before delete on public.account_roles
  for each row when (old.role_code='admin')
  execute function liveschool_internal.protect_last_admin_update();
drop trigger if exists protect_last_admin_eligible_profile on public.profiles;
create trigger protect_last_admin_eligible_profile before update on public.profiles
  for each row when (old.status='active' and
    (new.status is distinct from old.status or new.user_id is distinct from old.user_id))
  execute function liveschool_internal.protect_last_admin_update();
drop trigger if exists protect_last_admin_eligible_profile_delete on public.profiles;
create trigger protect_last_admin_eligible_profile_delete before delete on public.profiles
  for each row when (old.status='active')
  execute function liveschool_internal.protect_last_admin_update();
commit;
