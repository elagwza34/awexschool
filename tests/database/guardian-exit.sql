do $$ begin
 if current_database()<>'stage_race' or inet_server_addr() is distinct from '127.0.0.1'::inet
 then raise exception 'Isolated fixture only';end if;
end $$;
create table if not exists auth.sessions(user_id uuid,id uuid default gen_random_uuid());
create table if not exists auth.refresh_tokens(user_id text, revoked boolean);
create table if not exists public.account_lifecycle_audit(actor_id uuid,account_id uuid,action text,reason text);
grant usage on schema realtime,storage to authenticated;
grant select on realtime.messages,storage.objects to authenticated;
create policy exit_test on storage.objects for select to authenticated using(bucket_id='fixture-exit');
do $$ begin
 if to_regprocedure('liveschool_internal.assurance_ok()') is null then
 execute 'create function liveschool_internal.assurance_ok() returns boolean language sql as ''select true''';end if;
 if to_regprocedure('public.require_assurance()') is null then
 execute 'create function public.require_assurance() returns void language plpgsql as ''begin return;end''';end if;
end $$;
\ir ../../supabase/migrations/20261219060000_account_status_transitions.sql
\ir ../../supabase/migrations/20261222011000_guardian_exit_review.sql
alter table public.profiles add column if not exists created_at timestamptz default now();
\ir ../../supabase/migrations/20261222012000_isolate_qa_archive.sql
begin;
do $$
declare f public.race_fixture; g uuid; a uuid:=md5('admin')::uuid; u uuid; k uuid; sid uuid:=gen_random_uuid(); token uuid:=gen_random_uuid(); old_count int; charge uuid; refund uuid; paid bigint;
begin
 select * into strict f from public.race_fixture;
 g:=f.parent_id;
 select student into strict u from finance.orders where id=f.item;
 select id into strict charge from finance.claims where order_id=f.item and submitted_by=g;
 select payable_minor/2 into strict paid from finance.orders where id=f.item;
 perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
 assert finance_review_payment(charge,'Checked');
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert finance_settle_payment(charge,true,paid,'Verified');
 perform set_config('request.jwt.claim.sub',g::text,true);
 refund:=finance_request_refund(charge,1,gen_random_uuid(),'Pending review');
 assert refund is not null;
 select count(*) into old_count from public.group_members where student_id=u;
 insert into auth.sessions(user_id,id) values(g,sid);
 insert into auth.refresh_tokens values(g::text,false);
 perform set_config('realtime.topic','liveschool:inbox:'||g,true);
 insert into realtime.messages values('broadcast','liveschool:inbox:'||g,'{}');
 insert into storage.objects(bucket_id,name) values('fixture-exit','sample');
 perform set_config('request.jwt.claim.sub',g::text,true);
 perform set_config('request.jwt.claims',json_build_object('session_id',sid)::text,true);
 set local role authenticated;
 assert exists(select from realtime.messages where topic='liveschool:inbox:'||g);
 assert exists(select from storage.objects where bucket_id='fixture-exit');
 assert not has_function_privilege('authenticated','public.process_guardian_exit(uuid,uuid,uuid,uuid,text,text,text,text,text)','execute');
 assert request_guardian_exit();
 assert not request_guardian_exit();
 select id into strict k from guardian_exit_queue() where state='requested';
 reset role;
 assert process_guardian_exit(f.peer,k,g,token,'deactivate','begin','review','identity','settlement')='denied';
 assert process_guardian_exit(a,k,g,token,'deactivate','begin','review','','')='denied';
 assert process_guardian_exit(a,k,g,token,'deactivate','begin','review','identity','settlement')='pending';
 assert not exists(select from public.guardian_links where guardian_id=g);
 assert exists(select from public.guardian_links where guardian_id=f.peer and student_id=u);
 perform set_config('request.jwt.claim.sub',f.peer::text,true);
 assert not exists(select from archived_operational_profiles());
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert exists(select from archived_operational_profiles() where user_id=g);
 update auth.users set raw_app_meta_data='{"qa_run":"fixture"}' where id=g;
 assert not exists(select from archived_operational_profiles() where user_id=g);
 begin
   insert into liveschool_internal.account_transition(target,actor,request_id,operation)
   values(g,a,gen_random_uuid(),'reactivate');
   assert false;
 exception when insufficient_privilege then null;end;
 update auth.users set raw_app_meta_data=null where id=g;
 perform set_config('request.jwt.claim.sub',g::text,true);
 assert exists(select from liveschool_internal.guardian_exit_links where request=k and student=u);
 assert exists(select from finance.claims where submitted_by=g and order_id=f.item);
 assert exists(select from public.profiles where user_id=u and status='active');
 assert (select count(*) from public.group_members where student_id=u)=old_count;
 set local role authenticated;
 assert not exists(select from realtime.messages where topic='liveschool:inbox:'||g);
 assert not exists(select from storage.objects where bucket_id='fixture-exit');
 assert guardian_day_summary(u) is null;
 begin perform require_assurance();assert false;exception when insufficient_privilege then null;end;
 reset role;
 update auth.users set banned_until=now()+interval '1 year' where id=g;
 assert process_guardian_exit(a,k,g,token,'deactivate','verify','','','')='sessions-pending';
 delete from auth.sessions where id=sid;
 update auth.refresh_tokens set revoked=true where user_id=g::text;
 token:=gen_random_uuid();
 assert process_guardian_exit(a,k,g,token,'deactivate','begin','review','identity','settlement')='pending';
 assert process_guardian_exit(a,k,g,token,'deactivate','verify','','','')='complete';
 begin perform transition_account(a,g,gen_random_uuid(),'reactivate','begin');assert false;
 exception when insufficient_privilege then null;end;
 token:=gen_random_uuid();
 assert process_guardian_exit(a,k,g,token,'reactivate','begin','review','identity','')='denied';
 assert process_guardian_exit(a,k,g,token,'reactivate','begin','review','renewed','')='pending';
 update auth.users set banned_until=null where id=g;
 assert process_guardian_exit(a,k,g,token,'reactivate','verify','','','')='complete';
 assert not exists(select from public.guardian_links where guardian_id=g);
 assert exists(select from public.profiles where user_id=g and status='active');
 assert exists(select from finance.refunds where id=refund and claim=charge and requested_by=g and amount_minor=1);
 assert exists(select from public.guardian_links where guardian_id=f.peer and student_id=u);
 set local role authenticated;
 begin perform require_assurance();assert false;exception when insufficient_privilege then null;end;
 assert guardian_day_summary(u) is null;
end $$;
rollback;
select 'PASS guardian closure retains payer records, invalidates access and requires fresh authorization';
