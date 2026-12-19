begin read only;
do $verify$
begin
 if not exists(select from pg_db_role_setting s cross join lateral unnest(s.setconfig) x where s.setrole='authenticator'::regrole and x='pgrst.db_pre_request=public.require_assurance')
 or (select count(*) from pg_policies where policyname='live_account_required' and permissive='RESTRICTIVE')<>6
 or (select count(*) from pg_policies where policyname in ('teacher_factor_realtime','teacher_factor_storage') and permissive='RESTRICTIVE')<>2
 or not has_function_privilege('service_role','public.transition_account(uuid,uuid,uuid,text,text)','execute')
 or has_function_privilege('authenticated','public.transition_account(uuid,uuid,uuid,text,text)','execute')
 or has_function_privilege('anon','public.transition_account(uuid,uuid,uuid,text,text)','execute')
 or has_function_privilege('anon','public.set_teacher_mfa(boolean)','execute')
 or not has_function_privilege('authenticated','public.teacher_mfa_policy()','execute')
 or exists(select from unnest(array['authenticated','anon','service_role']) r where has_table_privilege(r,'public.account_lifecycle_audit','update,delete,truncate'))
 or (select count(*) from public.account_lifecycle_audit)<>12
 then raise exception 'Unexpected auth state'; end if;
end $verify$;
set local role anon;
select public.require_assurance();
reset role;
set local role authenticated;
do $test$
begin
 if liveschool_internal.active_request_account() or public.teacher_mfa_policy() then raise exception 'Invalid session/default'; end if;
end $test$;
reset role;
select count(*) audits from public.account_lifecycle_audit;
rollback;
