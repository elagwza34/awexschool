begin;
\if :{?connected_qa}
\else
\ir auto-group-setup.sql
\endif
insert into auth.users select md5(r)::uuid,r||'@service.test',now() from unnest(array['agent','tech','manager']) r;
insert into profiles select id,'Staff','active' from auth.users where email like '%@service.test';
insert into account_roles select id,case split_part(email,'@',1) when 'agent' then 'customer_service' when 'tech' then 'support' else 'manager' end
 from auth.users where email like '%@service.test';
do $$ declare a uuid:=md5('admin')::uuid; t uuid:=md5('teacher')::uuid; k uuid; token uuid:=gen_random_uuid();
begin
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert configure_service('technical',3,4,'urgent');
 assert configure_calendar('technical',10,60,array[1,3],'08:00','17:00','{}');
 assert not configure_service_levels('technical',11,20,a);
 assert configure_service_levels('technical',5,20,a);
 perform set_config('request.jwt.claim.sub',t::text,true);
 k:=open_service_ticket(token,'Login','Login unavailable','technical');
 begin perform configure_service_levels('technical',1,1,a);assert false;exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert not review_service_assignment(k,md5('tech')::uuid,'standard','');
 assert review_service_assignment(k,md5('tech')::uuid,'standard','Priority review');
 assert review_service_assignment(k,md5('tech')::uuid,'urgent','Incident confirmed');
 assert exists(select from liveschool_internal.support_clock where ticket=k and calendar->>'priority'='urgent' and response_due<=now()+interval '11 minutes');
 update liveschool_internal.support_clock set escalate_at=now()+interval '3 minutes' where ticket=k;
 assert run_service_deadlines()=1;
 assert run_service_deadlines()=0;
 update liveschool_internal.support_clock set escalate_at=now()-interval '1 minute' where ticket=k;
 assert run_service_deadlines()=1;
 assert run_service_deadlines()=0;
 update liveschool_internal.support_clock set escalated_at=now()-interval '21 minutes' where ticket=k;
 assert run_service_deadlines()=1;
 assert run_service_deadlines()=0;
 assert (select count(*)=3 from liveschool_internal.support_log where ticket=k and event in ('warning_response','escalated','level2'));
 -- Preserve the normal ticket for the subsequent requester confirmation contract.
 begin
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert submit_operation('complaint',k,null,'Private concern',gen_random_uuid());
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert decide_operation((select id from liveschool_internal.operational_requests where kind='complaint' and resource=k),true,'Reviewed privately');
 update support_requests set status='resolved' where id=k;
 -- SA-30: even after review, a complaint requires an explicit closure decision.
 update liveschool_internal.support_clock set close_at=now()-interval '1 hour' where ticket=k;
 assert run_service_deadlines()=0;
 assert exists(select from support_requests where id=k and status='resolved');
 raise exception using errcode='Q3001';
 exception when sqlstate 'Q3001' then null;
 end;
end $$;
\if :{?connected_qa}
reset role;
commit;
\else
rollback;
\endif
select 'PASS scoped alert, escalation and recovery of remaining SLA after priority changes';
