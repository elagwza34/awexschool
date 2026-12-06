-- Expand migration (Stage A): add 'admin' to owner-only checks, keep 'owner'.
-- Copy-ready for Supabase SQL Editor. Owner executes manually.
-- Each function is CREATE OR REPLACE with ONLY the owner-only role array changed
-- from array['owner'] to array['owner','admin']. No other logic changed.
-- Historical migrations untouched.
BEGIN;

-- 1. finance.finance_delegate (source: 20261128170000_finance_core.sql)
create or replace function public.finance_delegate(p_actor uuid,p_course uuid,p_permission text,p_grant boolean,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare changed integer;
begin
  if not liveschool_internal.messaging_active(auth.uid(),array['owner','admin']) or p_grant is null
    or nullif(trim(p_reason),'') is null or p_permission is null
    or p_permission not in ('offers','review','confirm','discounts','refunds','report','expenses','compensation','payouts','accounting')
    then raise exception 'finance_denied' using errcode='42501'; end if;
  if p_grant then
    insert into finance.delegations values(p_actor,p_course,p_permission) on conflict do nothing;
  else
    delete from finance.delegations where actor=p_actor and course=p_course and permission=p_permission;
  end if;
  get diagnostics changed=row_count;
  if changed>0 then
    perform finance.log('finance_scope',p_actor,
      jsonb_build_object('course',p_course,'permission',p_permission,'granted',not p_grant),
      jsonb_build_object('course',p_course,'permission',p_permission,'granted',p_grant),trim(p_reason));
  end if;
  return changed>0;
end;
$$;

-- 2. finance.finance_method (source: 20261128170000_finance_core.sql)
create or replace function public.finance_method(p_kind text,p_account text,p_label text,p_instructions text,p_enabled boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare item finance.methods;
begin
  if not liveschool_internal.messaging_active(auth.uid(),array['owner','admin']) or p_enabled is null
    then raise exception 'finance_denied' using errcode='42501'; end if;
  insert into finance.methods(kind,account_scope,label,instructions,enabled)
  values(p_kind,upper(trim(p_account)),trim(p_label),coalesce(p_instructions,''),p_enabled)
  on conflict(kind,account_scope) do update set label=excluded.label,instructions=excluded.instructions,enabled=excluded.enabled
  returning * into item;
  perform finance.log('method_configuration',item.id,null,jsonb_build_object('kind',item.kind,'enabled',item.enabled),'Configured manual payment method');
  return item.id;
end;
$$;

-- 3. finance.finance_enable_course (source: 20261128170100_finance_access.sql)
create or replace function public.finance_enable_course(p_course uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if not liveschool_internal.messaging_active(auth.uid(),array['owner','admin']) or nullif(trim(p_reason),'') is null
    or not exists(select 1 from public.courses where id=p_course and status='published')
  then raise exception 'finance_denied' using errcode='42501'; end if;
  lock table public.course_enrollments, public.group_members in share mode;
  insert into finance.managed_courses values(p_course,clock_timestamp(),auth.uid()) on conflict do nothing;
  if not found then return false; end if;
  insert into finance.legacy_access(course,student,group_id)
  select p_course,e.student_id,null from public.course_enrollments e
  where e.course_id=p_course and e.status='active' and e.student_id is not null
  on conflict do nothing;
  return true;
end;
$$;

-- 4. public.owner_change_managed_account (source: 20261127130000_owner_administration.sql)
create or replace function public.owner_change_managed_account(p_account uuid, p_kind text, p_expected text, p_value text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_status text;
  v_roles text[];
begin
  if liveschool_internal.has_active_role(v_actor, array['owner','admin']) is distinct from true
     or p_account is null or p_account = v_actor or p_expected is null
     or p_value is null or p_expected = p_value then return false; end if;
  select status into v_status from public.profiles where user_id = p_account for update;
  if not found then return false; end if;
  perform 1 from public.account_roles where user_id = p_account order by role_code for update;
  select array_agg(role_code) into v_roles from public.account_roles where user_id = p_account;
  if v_roles is null or 'owner' = any(v_roles) then return false; end if;
  if p_kind = 'status' and v_status = p_expected and p_value in ('active', 'disabled') then
    update public.profiles set status = p_value where user_id = p_account;
  elsif p_kind = 'staff_role' and cardinality(v_roles) = 1 and v_roles[1] = p_expected
     and p_expected in ('admin', 'manager', 'support', 'customer_service')
     and p_value in ('admin', 'manager', 'support', 'customer_service') then
    update public.account_roles set role_code = p_value where user_id = p_account and role_code = p_expected;
    if not found then return false; end if;
  else
    return false;
  end if;
  insert into public.owner_account_activity (actor_id, account_id, kind, before_value, after_value)
    values (v_actor, p_account, p_kind, p_expected, p_value);
  return true;
end;
$$;

-- 5. public.owner_service_assignment_queue (source: 20261127130000_owner_administration.sql)
create or replace function public.owner_service_assignment_queue()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select case when liveschool_internal.has_active_role(auth.uid(), array['owner','admin']) then
    jsonb_build_object(
      'tickets', coalesce((
        select jsonb_agg(to_jsonb(t)) from (
          select id, title, status, service_category, assigned_staff_id
          from public.support_requests where status <> 'resolved'
          order by created_at desc, id limit 50
        ) t
      ), '[]'::jsonb),
      'staff', coalesce((
        select jsonb_agg(to_jsonb(s)) from (
          select p.user_id as id, p.display_name as name, r.role_code as role
          from public.profiles p join public.account_roles r on r.user_id = p.user_id
          where p.status = 'active' and r.role_code in ('support','customer_service')
          order by p.display_name, p.user_id, r.role_code
        ) s
      ), '[]'::jsonb)
    )
  else null end;
$$;

-- 6. public.reporting_activity executive flag (source: 20261128180000_reporting_activity.sql)
-- NOTE: reporting_activity is large; only the executive flag line changes.
-- Generate the full CREATE OR REPLACE from pg_get_functiondef(oid) with the single line:
--   executive boolean := liveschool_internal.has_active_role(caller_id, array['owner']);
-- changed to:
--   executive boolean := liveschool_internal.has_active_role(caller_id, array['owner','admin']);
-- (See the read-only helper query at the bottom of this file.)

COMMIT;

-- ============================================================================
-- READ-ONLY helper: list ALL remaining owner-only functions to expand.
-- Run this AFTER the above to find functions still using array['owner'] (owner-only).
-- For each, run: SELECT pg_get_functiondef(oid) FROM pg_proc WHERE oid = '<oid>';
-- Then CREATE OR REPLACE with array['owner'] -> array['owner','admin'] (owner kept).
-- ============================================================================
-- SELECT p.oid::regprocedure::text AS fn, pg_get_functiondef(p.oid) AS def
-- FROM pg_proc p
-- WHERE p.pronamespace = 'public'::regnamespace
--   AND pg_get_functiondef(p.oid) LIKE '%array[''owner'']%'
--   AND pg_get_functiondef(p.oid) NOT LIKE '%array[''owner'',''admin'']%'
--   AND pg_get_functiondef(p.oid) NOT LIKE '%array[''owner'', ''admin'']%'
-- ORDER BY fn;