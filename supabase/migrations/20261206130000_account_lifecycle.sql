-- Account lifecycle hardening: deactivation/reactivation/delete safeguards.
-- Owner executes manually via Supabase SQL Editor. Historical migrations unchanged.
-- Adds: concurrency-safe last-admin guard (advisory lock), profile-delete guard,
-- immutable lifecycle audit table, and a RESTRICT/NO-ACTION dependency inspector.
BEGIN;

-- Serialize all last-admin checks so two concurrent admin deletions cannot both
-- observe the other as "still present" and eliminate the final admin.
create or replace function liveschool_internal.protect_last_admin_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('liveschool:last_admin_guard')::bigint);
  if old.role_code = 'admin'
     and liveschool_internal.active_admin_count_excluding(old.user_id) = 0 then
    raise exception 'cannot demote or remove the last active admin'
      using errcode = '23514';
  end if;
  return old;
end;
$$;

create or replace function liveschool_internal.protect_last_admin_suspension()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('liveschool:last_admin_guard')::bigint);
  if new.status = 'disabled' and old.status = 'active'
     and exists (select 1 from public.account_roles where user_id = old.user_id and role_code = 'admin')
     and liveschool_internal.active_admin_count_excluding(old.user_id) = 0 then
    raise exception 'cannot suspend the last active admin'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Guard profile deletion (cascade root for account_roles) as defense in depth.
create or replace function liveschool_internal.protect_last_admin_profile_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('liveschool:last_admin_guard')::bigint);
  if old.status = 'active'
     and exists (select 1 from public.account_roles where user_id = old.user_id and role_code = 'admin')
     and liveschool_internal.active_admin_count_excluding(old.user_id) = 0 then
    raise exception 'cannot delete the last active admin'
      using errcode = '23514';
  end if;
  return old;
end;
$$;

revoke all on function liveschool_internal.protect_last_admin_role() from public, anon, authenticated, service_role;
revoke all on function liveschool_internal.protect_last_admin_suspension() from public, anon, authenticated, service_role;
revoke all on function liveschool_internal.protect_last_admin_profile_delete() from public, anon, authenticated, service_role;

drop trigger if exists protect_last_admin_profile_delete on public.profiles;
create trigger protect_last_admin_profile_delete
  before delete on public.profiles
  for each row execute function liveschool_internal.protect_last_admin_profile_delete();

-- Immutable lifecycle audit. No FK to profiles so evidence survives deletion.
create table if not exists public.account_lifecycle_audit (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  account_id uuid not null,
  action text not null check (action in ('deactivate', 'reactivate', 'delete')),
  reason text,
  created_at timestamptz not null default now()
);

alter table public.account_lifecycle_audit enable row level security;
revoke all on public.account_lifecycle_audit from public, anon, authenticated, service_role;
grant insert on public.account_lifecycle_audit to service_role;
grant select on public.account_lifecycle_audit to authenticated;

drop policy if exists "Admins read lifecycle audit" on public.account_lifecycle_audit;
create policy "Admins read lifecycle audit"
  on public.account_lifecycle_audit
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.account_roles ar
      join public.profiles p on p.user_id = ar.user_id
      where ar.user_id = auth.uid()
        and ar.role_code = 'admin'
        and p.status = 'active'
    )
  );

-- Inspect RESTRICT / NO ACTION single-column FKs referencing profiles that still
-- hold rows for the user. CASCADE and SET NULL are allowed (and audited).
-- Lives in public so the server may call it via RPC; locked to service_role.
create or replace function public.delete_blockers(p_user uuid)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  rec record;
  blockers text[] := '{}';
  remaining boolean;
begin
  for rec in
    select nsp.nspname as schema, rel.relname as child, att.attname as col, con.confdeltype
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    join pg_attribute att on att.attrelid = con.conrelid and att.attnum = con.conkey[1]
    where con.contype = 'f'
      and con.confrelid = 'public.profiles'::regclass
      and nsp.nspname in ('public', 'liveschool')
      and array_length(con.conkey, 1) = 1
  loop
    if rec.confdeltype in ('r', 'a') then
      execute format('select exists(select 1 from %I.%I where %I = $1)', rec.schema, rec.child, rec.col)
        into remaining using p_user;
      if remaining then
        blockers := array_append(blockers, rec.schema || '.' || rec.child);
      end if;
    end if;
  end loop;
  return blockers;
end;
$$;

revoke all on function public.delete_blockers(uuid) from public, anon, authenticated;
grant execute on function public.delete_blockers(uuid) to service_role;

COMMIT;