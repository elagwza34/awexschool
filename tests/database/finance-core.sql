\set ON_ERROR_STOP on
begin;
insert into auth.users
select id,id::text||'@fixture.test',now() from unnest(array[
'00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000012',
'00000000-0000-0000-0000-000000000013','00000000-0000-0000-0000-000000000014',
'00000000-0000-0000-0000-000000000015']::uuid[]) id;
insert into public.profiles select id,'Fixture account','active' from auth.users;
insert into public.account_roles values
('00000000-0000-0000-0000-000000000011','owner'),
('00000000-0000-0000-0000-000000000012','admin'),
('00000000-0000-0000-0000-000000000013','student'),
('00000000-0000-0000-0000-000000000014','student'),
('00000000-0000-0000-0000-000000000015','parent');
insert into public.guardian_links values ('00000000-0000-0000-0000-000000000015','00000000-0000-0000-0000-000000000013');
insert into public.courses values ('00000000-0000-0000-0000-000000000101','Fixture course','test','published',null);
insert into public.course_enrollments values ('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-000000000014','00000000-0000-0000-0000-000000000014','active');
create temporary table fixture(id uuid primary key, tag text);
grant select,insert on fixture to authenticated;
set local role authenticated;
do $case$
declare administrator uuid:='00000000-0000-0000-0000-000000000012';
 owner uuid:='00000000-0000-0000-0000-000000000011';
 learner uuid:='00000000-0000-0000-0000-000000000013';
 legacy uuid:='00000000-0000-0000-0000-000000000014';
 guardian uuid:='00000000-0000-0000-0000-000000000015';
 course uuid:='00000000-0000-0000-0000-000000000101';
 method uuid; offer uuid; order_key uuid; claim uuid; refund uuid; request uuid:=gen_random_uuid();
begin
 perform set_config('request.jwt.claim.sub',owner::text,true);
 perform public.finance_delegate(owner,course,'offers',true,'test');
 perform public.finance_delegate(owner,course,'confirm',true,'test');
 perform public.finance_delegate(owner,course,'refunds',true,'test');
 perform public.finance_delegate(administrator,course,'refunds',true,'test');
 perform public.finance_delegate(administrator,course,'review',true,'test');
 perform public.finance_delegate(owner,course,'discounts',true,'test');
 perform public.finance_enable_course(course,'test scope');
 method:=public.finance_method('cash','FIXTURE','Fixture cash','Test evidence',true);
 offer:=public.finance_create_offer(course,null,'Fixture plan','monthly',10000,30,0,now()-interval '1 hour',null,null);
 perform public.finance_transition_offer(offer,true,'test offer');
 perform public.finance_coupon(offer,'QA',null,2000,now()-interval '1 hour',now()+interval '1 hour',1,1,'test discount');

 perform set_config('request.jwt.claim.sub',legacy::text,true);
 if not public.finance_learning_access(course) then raise exception 'legacy access lost'; end if;

 perform set_config('request.jwt.claim.sub',guardian::text,true);
 order_key:=public.finance_place_order(offer,learner,request,'QA',null);
 if public.finance_place_order(offer,learner,request,'QA',null)<>order_key then raise exception 'order retry failed'; end if;
 if not exists(select 1 from public.finance_my_orders() where id=order_key and payable_minor=8000 and discount_minor=2000 and subscription_state='pending_payment')
   then raise exception 'order snapshot mismatch'; end if;
 claim:=public.finance_submit_payment(order_key,method,' q A - 1 ',gen_random_uuid(),null);

 perform set_config('request.jwt.claim.sub',learner::text,true);
 if exists(select 1 from public.finance_my_orders() where id=order_key) or public.finance_learning_access(course)
   then raise exception 'premature or unrelated access'; end if;
 begin
   perform public.finance_settle_payment(claim,true,8000,'unauthorized confirmer');
   raise exception 'student confirmed';
 exception when insufficient_privilege then null;
 end;

 perform set_config('request.jwt.claim.sub',administrator::text,true);
 if not public.finance_review_payment(claim,'cash record independently reviewed') then raise exception 'review not recorded'; end if;
 perform set_config('request.jwt.claim.sub',owner::text,true);
 if not public.finance_settle_payment(claim,true,8000,'cash receipt confirmed') then raise exception 'confirmation failed'; end if;
 if public.finance_settle_payment(claim,true,8000,'retry confirmation') then raise exception 'duplicate confirmation'; end if;
 perform set_config('request.jwt.claim.sub',guardian::text,true);
 if not exists(select 1 from public.finance_my_orders() where id=order_key and subscription_state='pending_academic_approval')
   then raise exception 'confirmed payment went active without enrollment'; end if;
 insert into fixture values(order_key,'order'),(claim,'claim');
end
$case$;
reset role;
insert into public.course_enrollments values ('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-000000000013','00000000-0000-0000-0000-000000000013','active');
insert into public.courses values ('00000000-0000-0000-0000-000000000102','Unscoped fixture course','test','published',null);
insert into finance.postings(course,currency,kind,amount_minor,source,actor) values
  ('00000000-0000-0000-0000-000000000102','EGP','adjustment',9007199254740993,gen_random_uuid(),'00000000-0000-0000-0000-000000000011');
set local role authenticated;
do $case$
declare learner uuid:='00000000-0000-0000-0000-000000000013';
 guardian uuid:='00000000-0000-0000-0000-000000000015';
 admin uuid:='00000000-0000-0000-0000-000000000012';
 owner uuid:='00000000-0000-0000-0000-000000000011';
 course uuid:='00000000-0000-0000-0000-000000000101';
 claim uuid:=(select id from fixture where tag='claim');
 refund uuid;
begin
 perform set_config('request.jwt.claim.sub',learner::text,true);
 if not public.finance_learning_access(course) then raise exception 'both approvals did not activate'; end if;

 for n in 1..2 loop
   perform set_config('request.jwt.claim.sub',guardian::text,true);
   refund:=public.finance_request_refund(claim,4000,gen_random_uuid(),'fixture refund');
   perform set_config('request.jwt.claim.sub',admin::text,true);
   if not public.finance_approve_refund(refund,'independent refund approval') then raise exception 'refund approval failed'; end if;
   perform set_config('request.jwt.claim.sub',owner::text,true);
   if not public.finance_settle_refund(refund,'REFUND'||n,'independent refund settlement') then raise exception 'refund settlement failed'; end if;
   perform set_config('request.jwt.claim.sub',learner::text,true);
   if public.finance_learning_access(course) is distinct from (n=1) then raise exception 'refund access behavior incorrect'; end if;
 end loop;

 perform set_config('request.jwt.claim.sub',owner::text,true);
 if not exists(select 1 from public.finance_report(now()-interval '1 hour',now()+interval '1 hour') x
   where x.course='00000000-0000-0000-0000-000000000101'::uuid and collections='8000' and discounts='2000' and refunds='8000' and net_collections='0')
   then raise exception 'report mismatch'; end if;

 if not exists(select 1 from public.finance_transactions(now()-interval '1 hour',now()+interval '1 hour') x
   where x.kind='collection' and x.amount_minor='8000')
   or (select count(*) from public.finance_transactions(now()-interval '1 hour',now()+interval '1 hour') x
     where x.kind='refund' and x.amount_minor='-4000') <> 2
   or not exists(select 1 from public.finance_transactions(now()-interval '1 hour',now()+interval '1 hour') x
     where x.kind='adjustment' and x.amount_minor='9007199254740993')
   then raise exception 'export postings mismatch'; end if;

 perform set_config('request.jwt.claim.sub',admin::text,true);
 if exists(select 1 from public.finance_transactions(now()-interval '1 hour',now()+interval '1 hour'))
   then raise exception 'undelegated admin can export'; end if;

 perform set_config('request.jwt.claim.sub',owner::text,true);
 perform public.finance_delegate(admin,course,'report',true,'fixture export delegation');
 perform set_config('request.jwt.claim.sub',admin::text,true);
 if (select count(*) from public.finance_transactions(now()-interval '1 hour',now()+interval '1 hour') x
     where x.kind in ('collection','refund')) <> 3
   or exists(select 1 from public.finance_transactions(now()-interval '1 hour',now()+interval '1 hour') x
     where x.course='00000000-0000-0000-0000-000000000102'::uuid)
   then raise exception 'delegated admin export scope mismatch'; end if;

 perform set_config('request.jwt.claim.sub',guardian::text,true);
 if exists(select 1 from public.finance_transactions(now()-interval '1 hour',now()+interval '1 hour'))
   then raise exception 'guardian can export'; end if;
end
$case$;
reset role;
rollback;
