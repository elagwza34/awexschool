begin;
\ir auto-group-setup.sql
insert into auth.users select md5(r)::uuid,r||'@service.test',now() from unnest(array['agent','tech','manager']) r;
insert into profiles select id,'Staff','active' from auth.users where email like '%@service.test';
insert into account_roles select id,case split_part(email,'@',1) when 'agent' then 'customer_service' when 'tech' then 'support' else 'manager' end
 from auth.users where email like '%@service.test';
do $$ declare a uuid:=md5('admin')::uuid; t uuid:=md5('teacher')::uuid; k uuid; token uuid:=gen_random_uuid();
begin
 assert not has_function_privilege('anon','public.await_requester(uuid,text)','execute');
 assert liveschool_internal.service_due('2026-12-17 16:30+02',interval '1 hour',
 '{"priority":"standard","days":[1,2,3,4,7],"opens":"09:00","closes":"17:00","holidays":["2026-12-20"]}')='2026-12-21 09:30+02'::timestamptz;
 assert liveschool_internal.service_due('2026-12-17 16:30+02',interval '1 hour','{"priority":"urgent"}')='2026-12-17 17:30+02'::timestamptz;
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert configure_service('technical',3,4,'urgent');
 assert configure_calendar('technical',10,60,array[1,3],'08:00','17:00','{}');
 perform set_config('request.jwt.claim.sub',t::text,true);
 k:=open_service_ticket(token,'Login','Login unavailable','technical');
 assert exists(select from liveschool_internal.support_clock where ticket=k and solution_due-response_due=interval '50 minutes' and responded_at is null);
 assert not await_requester(k,'Pause');
 perform set_config('request.jwt.claim.sub',md5('tech')::uuid::text,true);
 assert not await_requester(k,'Before reply');
 perform messaging_reply_to_ticket(k,gen_random_uuid(),'Which device are you using?');
 assert await_requester(k,'Device information required');
 assert not await_requester(k,'Retry');
 assert exists(select from liveschool_internal.support_clock where ticket=k and responded_at is not null and solution_due is null);
 perform set_config('request.jwt.claim.sub',t::text,true);
 perform messaging_reply_to_ticket(k,gen_random_uuid(),'Desktop');
 assert exists(select from liveschool_internal.support_clock where ticket=k and waiting_since is null and solution_due is not null);
end $$;
rollback;
select 'PASS calendar, continuous critical response, controlled resolution pause and automatic resume';
