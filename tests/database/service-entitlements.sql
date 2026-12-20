begin;
insert into auth.users select md5(r)::uuid,r||'@fixture.test',now() from unnest(array['student','parent','teacher','admin','reviewer','other']) r;
insert into public.profiles select id,'Fixture','active' from auth.users where email like '%@fixture.test';
insert into public.account_roles select id,case split_part(email,'@',1) when 'reviewer' then 'admin' when 'other' then 'student' else split_part(email,'@',1) end from auth.users where email like '%@fixture.test';
insert into public.grades values('p2','stage');
insert into public.subjects values('math');
insert into public.teacher_profiles values(md5('teacher')::uuid,'math');
insert into public.guardian_links values(md5('parent')::uuid,md5('student')::uuid);
do $$ begin assert exists(select from public.courses where id=md5('c')::uuid and status='published' and title='Math'); end $$;
insert into finance.managed_courses values(md5('c')::uuid,now(),md5('admin')::uuid);
insert into finance.delegations select md5('admin')::uuid,md5('c')::uuid,p from unnest(array['offers','confirm']) p;
insert into finance.delegations values(md5('reviewer')::uuid,md5('c')::uuid,'review');
insert into public.remedial_classes(id,name,description,objectives,grade_id,subject_id,teacher_id,starts_on,ends_on,capacity,status)
 values(md5('class')::uuid,'Math support','','','p2','math',md5('teacher')::uuid,current_date,current_date+30,1,'active');
insert into public.remedial_permissions values(md5('admin')::uuid,'members');
insert into finance.methods(id,kind,account_scope,label,instructions,enabled) values(md5('cash')::uuid,'cash','cash','Cash','Manual fixture',true);
set local role authenticated;
do $$
declare c uuid:=md5('c')::uuid; r uuid:=md5('class')::uuid; s uuid:=md5('student')::uuid;
 o uuid; price uuid; payment uuid; request uuid:=gen_random_uuid();
begin
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 begin perform public.finance_remedial_offer(c,r,2500,30,'teacher'); assert false; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 price:=public.finance_remedial_offer(c,r,2500,30,'admin price');
 perform set_config('fixture.price',price::text,true);
 perform set_config('request.jwt.claim.sub',s::text,true);
 begin perform public.finance_place_order(price,s,request); assert false; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 perform public.remedial_member(r,s,true);
 perform public.remedial_member(r,s,true);
 begin perform public.remedial_member(r,md5('other')::uuid,true); assert false; exception when invalid_parameter_value then null; end;
 perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
 assert jsonb_array_length(public.finance_catalog()->'offers')=1;
 begin perform public.finance_place_order(price,md5('other')::uuid,request); assert false; exception when insufficient_privilege then null; end;
 o:=public.finance_place_order(price,s,gen_random_uuid());
 payment:=public.finance_submit_payment(o,md5('cash')::uuid,'CASH-REJECTED',gen_random_uuid(),null);
 perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
 assert public.finance_review_payment(payment,'review');
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 assert public.finance_settle_payment(payment,false,null,'payment not received');
 perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
 assert exists(select from public.finance_my_orders() where id=o and payment_state='rejected' and subscription_state='pending_payment');
 assert public.finance_cancel_order(o,'cancel unpaid');
 assert not public.finance_cancel_order(o,'repeat cancel');
 assert exists(select from public.finance_my_orders() where id=o and subscription_state='cancelled');
 o:=public.finance_place_order(price,s,request);
 assert o=public.finance_place_order(price,s,request);
 begin perform public.finance_place_order(price,s,gen_random_uuid()); assert false;
 exception when invalid_parameter_value then assert sqlerrm='existing_order_or_subscription'; end;
 payment:=public.finance_submit_payment(o,md5('cash')::uuid,'CASH-P2',gen_random_uuid(),null);
 perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
 assert public.finance_review_payment(payment,'review');
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 begin perform public.finance_settle_payment(payment,true,2499,'wrong amount'); assert false; exception when invalid_parameter_value then null; end;
 if current_setting('fixture.interrupted',true)='on' then
   perform public.remedial_member(r,s,false);
 end if;
 assert public.finance_settle_payment(payment,true,2500,'confirmed fixture');
 assert not public.finance_settle_payment(payment,true,2500,'repeat');
 if current_setting('fixture.interrupted',true)='on' then
   perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
   assert exists(select from public.finance_my_orders() where id=o and subscription_state='pending_academic_approval');
   perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
   perform public.remedial_member(r,s,true);
   perform public.remedial_member(r,s,true);
 end if;
 perform set_config('request.jwt.claim.sub',s::text,true);
end $$;
-- Entitlement starts when payment and membership are both valid. Check access in a subsequent statement.
do $$
declare c uuid:=md5('c')::uuid; original uuid; renewal uuid; s uuid:=md5('student')::uuid;
 price uuid:=current_setting('fixture.price')::uuid;
begin
 assert not exists(select from public.finance_my_orders());
 assert public.finance_catalog()#>>'{subscriptions,0,state}'='active';
 assert public.finance_catalog()#>>'{subscriptions,0,kind}'='remedial';
 assert not public.finance_learning_access(c);
 perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
 assert exists(select from public.finance_my_orders() where subscription_state='active');
 assert jsonb_array_length(public.finance_catalog()->'subscriptions')=0;
 select id into strict original from public.finance_my_orders() where subscription_state='active';
 renewal:=public.finance_place_order(price,s,gen_random_uuid(),null,original);
 assert renewal<>original;
 assert exists(select from public.finance_my_orders() where id=original and subscription_state='active');
 perform set_config('fixture.renewal_id',renewal::text,true);
 begin perform public.finance_place_order(price,s,gen_random_uuid(),null,original); assert false;
 exception when invalid_parameter_value then assert sqlerrm='existing_order_or_subscription'; end;
 assert public.finance_cancel_order(renewal,'cancel pending renewal');
 assert public.finance_cancel_order(original,'stop after paid term');
 begin perform public.finance_place_order(price,s,gen_random_uuid()); assert false;
 exception when invalid_parameter_value then assert sqlerrm='existing_order_or_subscription'; end;
end $$;
reset role;
do $$
declare s uuid:=md5('student')::uuid; r uuid:=md5('class')::uuid; c uuid:=md5('c')::uuid;
begin
 assert not exists(select from finance.postings where order_id=current_setting('fixture.renewal_id')::uuid);
 insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,remedial_class_id)
 values(md5('session')::uuid,md5('teacher')::uuid,'Math support',now()-interval '5 minutes',now()+interval '1 hour','scheduled',r);
 insert into public.session_roster_entries(session_id,student_id) values(md5('session')::uuid,s);
 insert into public.session_meetings values(md5('session')::uuid,'https://meet.google.com/abc-defg-hij');
 perform set_config('request.jwt.claim.sub',s::text,true);
 assert public.class_session_join_url(md5('session')::uuid)='https://meet.google.com/abc-defg-hij';
 assert finance.remedial_entitled(s,r) and liveschool_internal.remedial_chat_member(r,s);
 assert not finance.access_allowed(s,c,null) and not finance.access_allowed(s,c,md5('group')::uuid);
 assert (select count(*) from finance.postings where kind='collection')=1;
 update finance.entitlements set suspended_at=now() where student=s;
 assert not finance.remedial_entitled(s,r);
 assert public.class_session_join_url(md5('session')::uuid) is null;
 update finance.entitlements set suspended_at=null,starts_at=now()-interval '2 days',ends_at=now()-interval '1 day',grace_ends_at=now()-interval '1 day' where student=s;
 assert not liveschool_internal.remedial_chat_member(r,s);
end $$;
rollback;
