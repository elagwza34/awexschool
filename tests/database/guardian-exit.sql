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
\ir ../../supabase/migrations/20261222022000_guardian_manual_handoff.sql
\ir ../../supabase/migrations/20261222023000_scoped_finance_reporting.sql
begin;
do $$
declare f public.race_fixture; g uuid; a uuid:=md5('admin')::uuid; u uuid; k uuid; sid uuid:=gen_random_uuid(); token uuid:=gen_random_uuid(); old_count int; charge uuid; refund uuid; paid bigint; peer_charge uuid;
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
 perform set_config('request.jwt.claim.sub',f.peer::text,true);
 assert guardian_home_alerts(u)->>'balance'='true';
 assert exists(select from jsonb_array_elements(guardian_child_stages(u)) i where i->>'order'=f.item::text);
 assert guardian_child_stages(gen_random_uuid())='[]'::jsonb;
 peer_charge:=pay_stage(f.item,2,f.method,'PEER-ONLY',gen_random_uuid());
 perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
 assert finance_review_payment(peer_charge,'Checked');
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert finance_settle_payment(peer_charge,true,paid,'Verified');
 perform set_config('request.jwt.claim.sub',g::text,true);
 -- PA-09-03. Same obligation and separate payer receipts, including settlement replay.
 declare statement jsonb;
 begin
   assert (select count(*)=2 and sum(amount_minor)=paid*2 from finance.postings where order_id=f.item and kind='collection');
   select x into strict statement from jsonb_array_elements(family_balances(u,false)) x
    where x->'receipts'->0->>'reference'=charge::text;
   assert statement->>'remaining'='0' and (statement->>'paid')::bigint=2*paid;
   assert jsonb_array_length(statement->'receipts')=1 and not statement::text like '%'||peer_charge::text||'%';
   perform set_config('request.jwt.claim.sub',f.peer::text,true);
   select x into strict statement from jsonb_array_elements(family_balances(u,false)) x
    where x->'receipts'->0->>'reference'=peer_charge::text;
   assert jsonb_array_length(statement->'receipts')=1 and not statement::text like '%'||charge::text||'%';
   perform set_config('request.jwt.claim.sub',g::text,true);
 end;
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
 declare doc jsonb; issued uuid; scope_id uuid; operator_id uuid:=gen_random_uuid();
 begin
   assert guardian_handoff(k,'issue','VERIFY01',null) is null;
   assert not has_table_privilege('authenticated','liveschool_internal.guardian_handoffs','select');
   assert not has_function_privilege('anon','public.guardian_handoff(uuid,text,text,uuid)','execute');
   perform set_config('request.jwt.claim.sub',a::text,true);
   assert guardian_handoff(k,'issue','VERIFY01',null) is null;
   insert into auth.sessions(user_id,id) values(a,sid);
   delete from finance.delegations where actor=a and permission='report';
   assert guardian_handoff(k,'issue','VERIFY01',null) is null;
   select course into strict scope_id from finance.orders where id=f.item;
   insert into auth.users(id,email) values(operator_id,'permissions@example.invalid');
   insert into public.profiles values(operator_id,'Scoped operator','active');
   insert into public.account_roles values(operator_id,'admin');
   insert into auth.sessions(user_id,id) values(operator_id,gen_random_uuid());
   begin perform finance_delegate(a,scope_id,'report',true,'Self grant'); assert false;
   exception when insufficient_privilege then null;end;
   perform set_config('request.jwt.claim.sub',operator_id::text,true);
   assert finance_report_scopes() is null;
   perform set_config('request.jwt.claims',json_build_object('session_id',(select id from auth.sessions where user_id=operator_id))::text,true);
   assert finance_report_scopes() is null;
   update auth.users set email_confirmed_at=now() where id=operator_id;
   -- Each exception block restores the original synthetic identity and role.
   begin
     update auth.users set raw_app_meta_data='{"qa_run":"operator"}' where id=operator_id;
     set local role authenticated;
     assert finance_report_scopes() is null;
     begin perform finance_delegate(a,scope_id,'report',true,'QA staff');assert false;
     exception when insufficient_privilege then null;end;
     raise sqlstate 'P5561';
   exception when sqlstate 'P5561' then null;end;
   begin
     update auth.users set raw_app_meta_data='{"qa_run":"receiver"}' where id=a;
     set local role authenticated;
     assert not exists(select from jsonb_array_elements(finance_report_scopes()->'people') z where z->>'id'=a::text);
     begin perform finance_delegate(a,scope_id,'report',true,'QA target');assert false;
     exception when insufficient_privilege then null;end;
     raise sqlstate 'P5562';
   exception when sqlstate 'P5562' then null;end;
   declare tagged_course uuid;
   begin
     -- Explicit synthetic instructor and course in a rolled-back subtransaction.
     tagged_course:=gen_random_uuid();
     insert into auth.users(id,email,raw_app_meta_data) values(tagged_course,'course-scope@example.invalid','{"qa_run":"course"}');
     insert into public.courses(id,title,status,teacher_id,grade_id,subject_id)
       values(tagged_course,'Controlled draft','draft',tagged_course,'p2','math');
     assert exists(select from public.courses where id=tagged_course and teacher_id=tagged_course);
     set local role authenticated;
     assert not exists(select from jsonb_array_elements(finance_report_scopes()->'courses') z where z->>'id'=tagged_course::text);
     begin perform finance_delegate(a,tagged_course,'report',true,'QA course');assert false;
     exception when insufficient_privilege then null;end;
     raise sqlstate 'P5563';
   exception when sqlstate 'P5563' then null;end;
   set local role authenticated;
   assert finance_report_scopes()->'people' is not null;
   begin perform finance_delegate(f.peer,scope_id,'report',true,'Not staff'); assert false;
   exception when insufficient_privilege then null;end;
   assert finance_delegate(a,scope_id,'report',true,'Document responsibility');
   assert not finance_delegate(a,scope_id,'report',true,'Repeated');
   assert exists(select from jsonb_array_elements(finance_report_scopes()->'grants') r where r->>'actor'=a::text and r->>'course'=scope_id::text);
   reset role;
   perform set_config('request.jwt.claim.sub',a::text,true);
   perform set_config('request.jwt.claims',json_build_object('session_id',sid)::text,true);
   set local role authenticated;
   assert guardian_handoff(k,'issue','identity',null) is null;
   doc:=guardian_handoff(k,'issue','VERIFY01',null);
   assert doc is not null;
   issued:=(doc->>'issue')::uuid;
   assert jsonb_array_length(doc->'receipts')=1 and doc->'receipts'->0->>'receipt'=charge::text;
   assert doc->'receipts'->0->>'paid'=paid::text and doc->'receipts'->0->'refunds'->0->>'id'=refund::text;
   assert doc::text not like '%'||peer_charge::text||'%' and doc::text not like '%'||u::text||'%';
   assert guardian_handoff(k,'issue','VERIFY01',null) is null;
   assert guardian_handoff(k,'deliver','VERIFY01',issued) is null;
   reset role;
   perform set_config('request.jwt.claim.sub',operator_id::text,true);
   perform set_config('request.jwt.claims',json_build_object('session_id',(select id from auth.sessions where user_id=operator_id))::text,true);
   assert finance_delegate(a,scope_id,'report',false,'Scope revoked');
   assert not finance_delegate(a,scope_id,'report',false,'Repeat');
   assert (select count(*)=2 from finance.audit where action='finance_scope' and actor=operator_id and target=a);
   perform set_config('request.jwt.claim.sub',a::text,true);
   perform set_config('request.jwt.claims',json_build_object('session_id',sid)::text,true);
   assert guardian_handoff(k,'deliver','BLOCKED',issued) is null;
   assert guardian_handoff(k,'issue','DENIED02',null) is null;
   assert not exists(select from public.guardian_links where guardian_id=g);
   perform set_config('request.jwt.claim.sub',operator_id::text,true);
   perform set_config('request.jwt.claims',json_build_object('session_id',(select id from auth.sessions where user_id=operator_id))::text,true);
   assert finance_delegate(a,scope_id,'report',true,'Verified assignment');
   perform set_config('request.jwt.claim.sub',a::text,true);
   perform set_config('request.jwt.claims',json_build_object('session_id',sid)::text,true);
   set local role authenticated;
   assert guardian_handoff(k,'deliver','DELIVER01',issued)->>'delivered'=issued::text;
   assert guardian_handoff(k,'deliver','DELIVER02',issued) is null;
   reset role;
   assert exists(select from liveschool_internal.guardian_handoffs h where h.operator_id=a and delivery_ref='DELIVER01' and delivered is not null);
   assert not exists(select from public.guardian_links where guardian_id=g);
   begin
     perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
     assert finance_approve_refund(refund,'Approved after closure');
     perform set_config('request.jwt.claim.sub',a::text,true);
     assert finance_settle_refund(refund,'CLOSED-PAYER-QA','Fixture confirmation');
     assert not finance_settle_refund(refund,'CLOSED-PAYER-QA','Replay');
     doc:=guardian_handoff(k,'issue','VERIFY02',null);
     assert doc->'receipts'->0->'refunds'->0->>'status'='settled';
     assert not exists(select from public.guardian_links where guardian_id=g);
     assert exists(select from public.profiles where user_id=g and status='disabled');
     raise sqlstate 'P9901';
   exception when sqlstate 'P9901' then null;end;
   delete from auth.sessions where user_id=a and id=sid;
   perform set_config('request.jwt.claim.sub',g::text,true);
 end;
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
\ir ../../supabase/migrations/20261222031000_quarantine_qa_profiles.sql
\ir ../../supabase/migrations/20261222034000_quarantine_qa_business_writes.sql
-- The bootstrap uses the pre-intake table shape. Match the production UUID column.
alter table public.teacher_applications add column if not exists teacher_user_id uuid;
\ir ../../supabase/migrations/20261222041000_quarantine_qa_services.sql
begin;
do $qa$
declare tagged uuid:=gen_random_uuid(); boundary record; checked integer:=0;
begin
 assert not has_function_privilege('authenticated','liveschool_internal.quarantine_qa_profile()','execute');
 insert into auth.users(id,email,raw_app_meta_data) values(tagged,'isolated@example.invalid','{"qa_run":"isolated"}');
 begin insert into public.profiles(user_id,display_name,status) values(tagged,'QA','active');assert false;
 exception when insufficient_privilege then null;end;
 insert into public.profiles(user_id,display_name,status) values(tagged,'QA','disabled');
 begin update public.profiles set status='active' where user_id=tagged;assert false;
 exception when insufficient_privilege then null;end;
 begin insert into public.account_roles(user_id,role_code) values(tagged,'parent');assert false;
 exception when insufficient_privilege then null;end;
 assert not liveschool_internal.messaging_active(tagged);
 assert not has_function_privilege('authenticated','liveschool_internal.reject_qa_business_reference()','execute');
 for boundary in select t.tgrelid::regclass as target, a.attname as key
   from pg_trigger t join pg_attribute a on a.attrelid=t.tgrelid and a.attnum=any(t.tgattr)
   where t.tgname='block_qa_business_reference' and t.tgenabled='O'
 loop
   begin
    execute format('insert into %s(%I) values($1)',boundary.target,boundary.key) using tagged;
    assert false;
   exception when insufficient_privilege then assert sqlerrm='Account unavailable';end;
   checked:=checked+1;
 end loop;
 assert checked=39;
 declare guardian uuid; child uuid; first_id uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid(); child_id uuid:=gen_random_uuid();
 begin
   select parent_id into strict guardian from public.race_fixture;
   select o.student into strict child from public.race_fixture f join finance.orders o on o.id=f.item;
   insert into auth.sessions(user_id,id) values(guardian,first_id),(guardian,other_id),(child,child_id);
   perform set_config('request.jwt.claim.sub',guardian::text,true);
   perform set_config('request.jwt.claims',json_build_object('session_id',first_id)::text,true);
   set local role authenticated;
   assert guardian_course_plans(child) is null;
   assert jsonb_array_length(guardian_child_stages(child))>0;
   reset role;
   update public.guardian_links set guardian_access=array['academic','payments','finance'] where guardian_id=guardian and student_id=child;
   set local role authenticated;
   assert guardian_course_plans(child) is not null;
   assert guardian_home_alerts(child) is not null;
   reset role;
   delete from auth.sessions where id=first_id;
   set local role authenticated;
   assert guardian_course_plans(child) is null;
   assert guardian_home_alerts(child) is null;
   assert guardian_child_stages(child)='[]'::jsonb;
   assert guardian_day_summary(child) is null;
   assert guardian_recommendations(child) is null;
   perform set_config('request.jwt.claims',json_build_object('session_id',other_id)::text,true);
   assert guardian_course_plans(child) is not null;
   perform set_config('request.jwt.claim.sub',child::text,true);
   perform set_config('request.jwt.claims',json_build_object('session_id',child_id)::text,true);
   assert liveschool_internal.active_request_account();
   reset role;
 end;
 -- Existing stream and private object permission must fail with the same session ID.
 declare student uuid:=md5('student')::uuid; sid uuid:=gen_random_uuid();
 begin
   insert into auth.sessions(user_id,id) values(student,sid);
   perform set_config('request.jwt.claim.sub',student::text,true);
   perform set_config('request.jwt.claims',json_build_object('session_id',sid)::text,true);
   perform set_config('realtime.topic','liveschool:inbox:'||student,true);
   insert into realtime.messages values('broadcast','liveschool:inbox:'||student,'{}');
   insert into storage.objects(bucket_id,name) values('fixture-exit','old-qa-file');
   set local role authenticated;
   assert exists(select from storage.objects where name='old-qa-file');
   assert exists(select from realtime.messages where topic='liveschool:inbox:'||student);
   reset role;
   update auth.users set raw_app_meta_data=jsonb_build_object('qa_run','isolated') where id=student;
   set local role authenticated;
   assert not exists(select from storage.objects where name='old-qa-file');
   assert not exists(select from realtime.messages where topic='liveschool:inbox:'||student);
   reset role;
   update auth.users set raw_app_meta_data='{}'::jsonb where id=student;
 end;
 assert not exists(select from public.account_roles where user_id=tagged);
 assert exists(select from public.profiles where user_id=tagged and status='disabled');
 update public.profiles set status='active' where user_id=md5('student')::uuid;
 assert found;
end $qa$;
rollback;
