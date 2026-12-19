begin;
insert into auth.users(id,email) select md5(k)::uuid,k||'@example.test' from unnest(array['qa_actor','qa_user']) k;
insert into public.profiles(user_id) values(md5('qa_actor')::uuid),(md5('qa_user')::uuid);
insert into public.account_roles values(md5('qa_actor')::uuid,'admin'),(md5('qa_user')::uuid,'student');
insert into storage.objects values(md5('qa_user')::uuid);
insert into realtime.messages values(md5('qa_user')::uuid);
select set_config('request.jwt.claim.sub',md5('qa_user')::uuid::text,true);
insert into auth.sessions values(md5('qa_user')::uuid,md5('session')::uuid);
select set_config('request.jwt.claims',json_build_object('session_id',md5('session')::uuid)::text,true);
set local role authenticated;
do $$ begin
 perform public.require_assurance();
 perform set_config('test.mfa_denied','yes',true);
 begin
   perform public.require_assurance();
   raise exception 'MFA bypass';
 exception when insufficient_privilege then assert sqlerrm='teacher_mfa_required'; end;
 perform set_config('test.mfa_denied','no',true);
 assert exists(select from storage.objects) and exists(select from realtime.messages);
 assert exists(select from public.profiles);
 assert not has_function_privilege(current_user,'public.transition_account(uuid,uuid,uuid,text,text)','execute');
end $$;
reset role;
set local role service_role;
do $$ declare a uuid:=md5('qa_actor')::uuid; u uuid:=md5('qa_user')::uuid; r uuid:=md5('attempt')::uuid;
begin
 assert not has_table_privilege(current_user,'public.account_lifecycle_audit','delete');
 assert not has_table_privilege(current_user,'public.account_lifecycle_audit','update');
 assert public.transition_account(u,a,r,'deactivate','begin')='denied';
 assert public.transition_account(a,u,r,'deactivate','begin')='pending';
 assert public.transition_account(a,u,gen_random_uuid(),'reactivate','begin')='busy';
 assert public.transition_account(a,u,r,'deactivate','failed')='auth-error';
end $$;
reset role;
set local role authenticated;
do $$ begin
 assert auth.uid()=md5('qa_user')::uuid;
 begin
   perform public.require_assurance();
   raise exception 'disabled JWT accepted';
 exception when insufficient_privilege then assert sqlerrm='account_disabled'; end;
 assert not exists(select from storage.objects) and not exists(select from realtime.messages);
 assert not exists(select from public.profiles);
end $$;
reset role;
do $$ declare a uuid:=md5('qa_actor')::uuid; u uuid:=md5('qa_user')::uuid; r uuid:=gen_random_uuid();
begin
 assert public.transition_account(a,u,r,'deactivate','begin')='pending';
 update auth.users set banned_until=now()+interval '1 day' where id=u;
 assert public.transition_account(a,u,r,'deactivate','verify')='sessions-pending';
 delete from auth.sessions where user_id=u;
 insert into auth.refresh_tokens values(u::text,false);
 r:=gen_random_uuid();
 assert public.transition_account(a,u,r,'deactivate','begin')='pending';
 assert public.transition_account(a,u,r,'deactivate','verify')='sessions-pending';
 update auth.refresh_tokens set revoked=true where user_id=u::text;
 r:=gen_random_uuid();
 assert public.transition_account(a,u,r,'deactivate','begin')='pending';
 assert public.transition_account(a,u,r,'deactivate','verify')='complete';
 assert public.transition_account(a,u,r,'deactivate','verify')='stale';
 r:=gen_random_uuid();
 assert public.transition_account(a,u,r,'reactivate','begin')='pending';
 assert public.transition_account(a,u,r,'reactivate','verify')='auth-mismatch';
 assert (select status='disabled' from public.profiles where user_id=u);
 r:=gen_random_uuid();
 assert public.transition_account(a,u,r,'reactivate','begin')='pending';
 update auth.users set banned_until=null where id=u;
 assert public.transition_account(a,u,r,'reactivate','verify')='complete';
 assert (select status='active' from public.profiles where user_id=u);
 begin
   perform public.require_assurance();
   raise exception 'old session revived';
 exception when insufficient_privilege then assert sqlerrm='account_session_inactive'; end;
 assert (select count(*)=12 from public.account_lifecycle_audit where account_id=u);
end $$;
rollback;
\echo PASS suspension, retry, stale claims, private storage and realtime policy contracts
