begin;
set local lock_timeout='4s';
-- Keep the original service-only conversion of a new learner profile.
create or replace function public.assign_created_account_role(account_id uuid, assigned_role text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if account_id is null or assigned_role is null or assigned_role not in
    ('student','parent','teacher','support','manager','admin','customer_service') then
    return false;
  end if;
  perform 1 from public.account_roles where user_id=account_id for update;
  if (select count(*) from public.account_roles where user_id=account_id)<>1 then
    return false;
  end if;
  update public.account_roles set role_code=assigned_role
    where user_id=account_id and role_code in ('student','parent');
  return found;
end $$;
revoke all on function public.assign_created_account_role(uuid,text) from public,anon,authenticated;
grant execute on function public.assign_created_account_role(uuid,text) to service_role;
commit;
