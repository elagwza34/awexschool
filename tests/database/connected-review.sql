-- Isolated QA85. Require persisted group, purchase, communication and execution evidence.
begin;
do $$
declare t uuid:=md5('teacher')::uuid; a uuid:=md5('admin')::uuid; u uuid:=md5('student')::uuid;
 c uuid:=md5('c')::uuid; g uuid:=md5('group')::uuid; p uuid:=md5('parent')::uuid;
 k uuid; x uuid; h uuid;
begin
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert teacher_workspace()->'summary' is not null;
 assert jsonb_array_length(teacher_workspace()->'groups')>=1;
 assert teacher_service_report(g,null,current_date-5,current_date+1) is not null;
 assert exists(select from public.in_app_notifications where recipient_id=u);
 k:=submit_teacher_identity('Test professional teacher biography','Degree','01012345678','QA85 Teacher',0);
 assert k is not null and not review_teacher_profile(k,true,null);
 assert (select full_name is distinct from 'QA85 Teacher' from teacher_profiles where user_id=t);
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert review_teacher_profile(k,true,null);
 assert (select full_name='QA85 Teacher' from teacher_profiles where user_id=t);
 select ticket into strict h from liveschool_internal.support_clock where escalated_at is not null;
 update support_requests set status='resolved' where id=h;
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert respond_resolution(h,true,5);
 assert not respond_resolution(h,true,5);
 assert not resolution_available(h);
 select e.id into strict x from finance.earnings e join finance.postings z on z.source=e.id
   where e.teacher=t and z.amount_minor=5000;
 insert into finance.delegations select md5(r)::uuid,c,'payouts' from unnest(array['admin','reviewer']) r;
 assert not finance_set_cycle(c,t,now(),1,'Denied');
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert finance_set_cycle(c,t,now()-interval '30 minutes',1,'QA85 daily');
 begin perform finance_prepare_settlement(x,'early'); raise exception 'early settlement';
 exception when raise_exception then assert sqlerrm='cycle_open'; end;
 update finance.earnings set approved_at=now()-interval '1 hour' where id=x;
 k:=finance_prepare_settlement(x,'ready');
 assert k is not null and finance_prepare_settlement(x,'retry')=k;
 assert (select count(*)=1 from finance.postings where source=x);
 perform set_config('request.jwt.claim.sub',u::text,true);
 h:=open_message_thread('academic',c,t);
 assert h is not null;
 assert send_message(h,gen_random_uuid(),'QA learning question') is not null;
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert open_message_thread('academic',c,u)=h;
 assert send_message(h,gen_random_uuid(),'QA teacher reply') is not null;
 perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
 begin perform open_message_thread('academic',c,t); raise exception 'unrelated learner';
 exception when insufficient_privilege then null; end;
end $$;
commit;
select 'QA85 profile, resolution, teacher report and settlement eligibility verified';
