begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
-- This deployment has no private production tenant. Reject activation and role provisioning.
create function liveschool_internal.quarantine_qa_profile() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select from auth.users where id=new.user_id and raw_app_meta_data ? 'qa_run') then
   raise insufficient_privilege;
 end if;
 return new;
end $$;
revoke all on function liveschool_internal.quarantine_qa_profile() from public,anon,authenticated,service_role;
create trigger quarantine_qa_activation before insert or update of status,user_id on public.profiles
 for each row when(new.status='active') execute function liveschool_internal.quarantine_qa_profile();
create trigger quarantine_qa_role before insert or update of user_id,role_code on public.account_roles
 for each row execute function liveschool_internal.quarantine_qa_profile();
commit;

