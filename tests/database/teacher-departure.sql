begin;
\if :{?connected_qa}
\else
\ir auto-group-setup.sql
\endif
do $$ declare t uuid:=gen_random_uuid(); a uuid:=md5('admin')::uuid; b uuid:=md5('reviewer')::uuid;
 s uuid:=gen_random_uuid(); k uuid; ag uuid:=gen_random_uuid(); e uuid:=gen_random_uuid();
begin
 insert into auth.users values(t,'departure@fixture.test',now());
 insert into public.profiles values(t,'Departure','active');
 insert into public.account_roles values(t,'teacher');
 insert into public.teacher_profiles(user_id,subject_id,onboarding_details) values(t,'math','{"grades":["p2"]}');
 insert into public.learning_groups(id,teacher_id,course_id,name,weekday,starts_at_local,timezone,active,capacity)
 values(t,t,md5('c')::uuid,'Past group',3,'10:00','Africa/Cairo',true,1);
 insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,group_id)
 values(s,t,'Past',now()-interval '2 hours',now()-interval '1 hour','completed',t);
 insert into finance.agreements(id,teacher,course,mode,fixed_minor,starts_at,created_by)
 values(ag,t,md5('c')::uuid,'fixed',350,now()-interval '10 days',a);
 insert into finance.agreement_acceptances values(ag,t,now()-interval '9 days');
 insert into finance.earnings(id,agreement,teacher,session_id,amount_minor,requested_by,approved_by,approved_at)
 values(e,ag,t,s,350,a,b,now());
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert final_teacher_statement() is null;
 assert submit_operation('termination',t,null,'Handed over',gen_random_uuid());
 select id into strict k from liveschool_internal.operational_requests where actor=t;
 assert not decide_operation(k,true,'self');
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert not decide_operation(k,true,'Still teaching');
 update public.learning_groups set active=false where id=t;
 assert decide_operation(k,true,'Reviewed handover');
 assert not decide_operation(k,true,'repeat');
 assert final_teacher_statement() is null;
 assert not exists(select from public.account_roles where user_id=t);
 begin
   insert into public.account_roles values(t,'teacher');
   assert false;
 exception when raise_exception then assert sqlerrm='Reappointment review required'; end;
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert final_teacher_statement()#>>'{items,0,gross}'='350';
 assert submit_operation('inquiry',e,null,'When?',gen_random_uuid());
 assert not submit_operation('inquiry',gen_random_uuid(),null,'Other',gen_random_uuid());
 assert not submit_operation('termination',t,null,'Again',gen_random_uuid());
 update public.profiles set status='suspended' where user_id=t;
 assert final_teacher_statement() is null;
 assert not submit_operation('inquiry',e,null,'Suspended',gen_random_uuid());
end $$;
rollback;
\echo Teacher departure and retained earnings PASS
