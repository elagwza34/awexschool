begin;
do $$ declare
 a uuid:=md5('admin')::uuid; u uuid:=md5('other')::uuid; r record; g uuid; o uuid; items jsonb:='[]';
 k uuid; b uuid; q jsonb; x uuid; y uuid; method uuid; request uuid:=gen_random_uuid();
 payment uuid; line uuid; plan jsonb; slot int:=0; amount bigint; part int;first_end timestamptz;
begin
 perform set_config('request.jwt.claim.sub',a::text,true);
 for r in select distinct on (course_id) * from public.learning_groups where active order by course_id limit 2 loop
   insert into finance.delegations values(a,r.course_id,'refunds'),(md5('reviewer')::uuid,r.course_id,'refunds') on conflict do nothing;
   slot:=slot+1; g:=gen_random_uuid(); o:=gen_random_uuid();
   insert into public.learning_groups(id,teacher_id,course_id,name,weekday,starts_at_local,timezone,active,capacity)
   values(g,r.teacher_id,r.course_id,'Installment '||slot,slot,'12:00','Africa/Cairo',true,1);
   insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,group_id)
   values(gen_random_uuid(),r.teacher_id,'Future',now()+slot*interval '7 days',now()+slot*interval '7 days'+interval '1 hour','scheduled',g);
   insert into finance.offers(id,course,group_id,title,kind,price_minor,duration_days,available_from,published_at)
   values(o,r.course_id,g,'Test installment','single',slot*200,30,now(),now());
   items:=items||jsonb_build_object('offer',o,'policy','fixed','minimum',0);
 end loop;
 k:=publish_reserved_term('Test schedule','T3',items,0,0,240);
 perform set_config('request.jwt.claim.sub',u::text,true);
 begin
  declare p uuid:=md5('parent')::uuid; version uuid; offer_quote jsonb; package_key uuid; booked uuid[]; grade_code text; track_code text;
  begin
   insert into public.guardian_links(guardian_id,student_id,guardian_access) values(p,u,array['finance','booking','payments']);
   select grade,track into strict grade_code,track_code from finance.term_packages where id=k;
   assert request_student_details(grade_code,extract(year from now())::int,'Test Student','Profile',gen_random_uuid(),'Official Name',date '2010-01-01',track_code,null,'other@fixture.test',null);
   select id into strict version from liveschool_internal.operational_requests where kind='learner_record' and student=u and decision is null;
   perform set_config('request.jwt.claim.sub',a::text,true);
   assert decide_operation(version,true,'Verified');
   perform set_config('request.jwt.claim.sub',p::text,true);
   assert exists(select from jsonb_array_elements(family_packages()) z where z->>'id'=k::text);
   assert jsonb_array_length(family_term_price(u,k,array[(items->0->>'offer')::uuid],false)->'lines')=1;
   assert family_term_price(u,k,array[(items->0->>'offer')::uuid,(items->1->>'offer')::uuid],false)->>'net'='600';
   assert not has_function_privilege('authenticated','finance.accept_for(uuid,uuid,text,uuid[],uuid,jsonb)','execute');
   assert not has_function_privilege('anon','public.family_packages()','execute');
   begin
     assert not has_function_privilege('authenticated','finance.guardian_upgrade(uuid,jsonb)','execute');
     assert not has_function_privilege('anon','public.family_upgrade_price(uuid,uuid,uuid[])','execute');
     insert into finance.upgrade_policies values(k,a);
     offer_quote:=family_term_price(u,k,array[(items->0->>'offer')::uuid],false);
     package_key:=(offer_quote->>'offer')::uuid;
     booked:=checkout_family_packages(gen_random_uuid(),array[package_key],'[]','[]');
     select order_id into strict x from booking_payment_summary() where booking=package_key;
     select id into method from finance.methods where enabled limit 1;
     payment:=finance_submit_payment(x,method,'CREDIT-SINGLE',gen_random_uuid());
     perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
     assert finance_review_payment(payment,'Checked');
     perform set_config('request.jwt.claim.sub',a::text,true);
     assert finance_settle_payment(payment,true,200,'Confirmed');
     assert review_paid_booking(package_key,jsonb_build_object(x,'{}'::jsonb));
     perform set_config('request.jwt.claim.sub',p::text,true);
     declare refund_id uuid; reduced jsonb;
     begin
       update public.guardian_links set guardian_access=array['finance','booking','payments','refunds']
         where guardian_id=p and student_id=u;
       refund_id:=finance_request_refund(payment,100,gen_random_uuid(),'Correct original payer');
       begin perform family_upgrade_price(u,k,'{}');assert false;
       exception when raise_exception then assert sqlerrm='credit_review_required';end;
       perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
       assert finance_approve_refund(refund_id,'Reviewed partial');
       perform set_config('request.jwt.claim.sub',a::text,true);
       assert finance_settle_refund(refund_id,'FAMILY-UPGRADE-REFUND','Verified partial');
       assert not finance_settle_refund(refund_id,'FAMILY-UPGRADE-REFUND','Replay');
       perform set_config('request.jwt.claim.sub',p::text,true);
       reduced:=family_upgrade_price(u,k,'{}');
       assert reduced->>'credit'='100' and reduced->>'net'='500';
       booked:=checkout_family_packages(gen_random_uuid(),array[(reduced->>'offer')::uuid],'[]','[]');
       assert exists(select from finance.credit_uses cu where cu.source_order=x and cu.amount=100 and cu.booking=booked[1]);
       assert exists(select from finance.entitlements where order_id=x and revoked_at is null);
       raise sqlstate 'P9994';
     exception when sqlstate 'P9994' then null;end;
     assert family_upgrade_price(u,k,array[(items->0->>'offer')::uuid,(items->1->>'offer')::uuid])->>'net'='400';
     begin
       update finance.claims set submitted_by=u where id=payment;
       perform family_upgrade_price(u,k,'{}');
       assert false;
     exception when raise_exception then assert sqlerrm='credit_review_required';end;
     offer_quote:=family_upgrade_price(u,k,'{}');
     assert offer_quote->>'credit'='200' and offer_quote->>'net'='400';
     package_key:=(offer_quote->>'offer')::uuid;
     booked:=checkout_family_packages(request,array[package_key],'[]','[]');
     assert checkout_family_packages(request,array[package_key],'[]','[]')=booked;
     begin
       perform family_upgrade_price(u,k,'{}');
       assert false;
     exception when raise_exception then assert sqlerrm='credit_review_required';end;
     assert (select count(*)=1 from finance.credit_uses cu where source_order=x and cu.amount=200 and released is null);
     select order_id into strict y from booking_payment_summary() where booking=package_key;
     payment:=finance_submit_payment(y,method,'CREDIT-TERM',gen_random_uuid());
     perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
     assert finance_review_payment(payment,'Checked');
     perform set_config('request.jwt.claim.sub',a::text,true);
     assert finance_settle_payment(payment,true,400,'Confirmed');
     assert review_paid_booking(package_key,jsonb_build_object(y,'{}'::jsonb));
     assert (select count(*)=2 from finance.entitlements where order_id in(x,y) and student=u and revoked_at is null);
     raise sqlstate 'P9993';
   exception when sqlstate 'P9993' then null;end;
   offer_quote:=family_term_price(u,k,'{}',true);
   package_key:=(offer_quote->>'offer')::uuid;
   assert offer_quote->>'net'='600' and jsonb_array_length(offer_quote->'lines')=2;
   begin
    update finance.term_quotes set valid_until=now()-interval '1 second' where id=package_key;
    perform checkout_family_packages(request,array[package_key],'[]','[]');
    assert false;
   exception when raise_exception then assert sqlerrm='stale_cart';end;
   begin
    update public.guardian_links set guardian_access=array['finance'] where student_id=u and guardian_id=p;
    perform checkout_family_packages(request,array[package_key],'[]','[]');
    assert false;
   exception when insufficient_privilege then null;end;
   booked:=checkout_family_packages(request,array[package_key],'[]','[]');
   assert booked=array[package_key] and checkout_family_packages(request,array[package_key],'[]','[]')=booked;
   select first_paid_item,order_id into strict x,y from booking_payment_summary() where booking=package_key and first_paid_item<>order_id;
   select id into method from finance.methods where enabled limit 1;
   payment:=finance_submit_payment(x,method,'FAMILY-TERM',gen_random_uuid());
   perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
   assert finance_review_payment(payment,'Checked');
   perform set_config('request.jwt.claim.sub',a::text,true);
   assert finance_settle_payment(payment,true,600,'Confirmed');
   assert review_paid_booking(package_key,jsonb_build_object(x,'{}'::jsonb,y,'{}'::jsonb));
   assert (select count(*)=2 from finance.entitlements where order_id in(x,y) and student=u);
   assert (select count(*)=2 from public.group_members gm join finance.entitlements e on e.group_id=gm.group_id and e.student=gm.student_id where gm.student_id=u and e.order_id in (x,y));
   assert not exists(select from finance.entitlements where student=p);
   raise sqlstate 'P9992';
  end;
 exception when sqlstate 'P9992' then null;end;
 q:=student_term_quote(k,'term','{}'); b:=(q->>'request')::uuid;
 assert accept_term(k,'term','{}',b,q->'quote')=b;
 select first_paid_item,order_id into strict x,y from booking_payment_summary() where booking=b and first_paid_item<>order_id;
 select id into method from finance.methods where enabled limit 1;

 select jsonb_agg(jsonb_build_object('id',o1.id,'amount',o1.payable_minor/2,'due',now()+part_no*interval '1 hour','opens',true))
 into plan from finance.orders o1 cross join generate_series(1,2) part_no where o1.id in (x,y);
 begin perform publish_staged_plan(b,plan,5);assert false;exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin perform publish_staged_plan(b,plan-0,5);assert false;exception when raise_exception then assert sqlerrm='invalid_subject_total';end;
 assert publish_staged_plan(b,plan,5);
 begin
  declare parent_id uuid:=md5('parent')::uuid; peer uuid:=gen_random_uuid(); claim_a uuid; claim_b uuid;
  begin
   insert into auth.users values(peer,'payer2@fixture.test',now());
   insert into public.profiles values(peer,'Fixture parent','active');
   insert into public.account_roles values(peer,'parent');
   insert into public.guardian_links(guardian_id,student_id,guardian_access) values(parent_id,u,array['finance','payments','refunds']),(peer,u,array['finance','payments','refunds']);
   perform set_config('request.jwt.claim.sub',parent_id::text,true);
   assert jsonb_array_length(family_stages())=4;
   if current_database()='stage_race' then
    assert inet_server_addr()='127.0.0.1'::inet;
    create table public.race_fixture as select parent_id,peer,x as item,method;
    return;
   end if;
   payment:=pay_stage(x,1,method,'GUARDIAN1',request);
   assert pay_stage(x,1,method,'GUARDIAN1',request)=payment;
   claim_a:=payment;
   for part in 1..2 loop
    perform set_config('request.jwt.claim.sub',peer::text,true);
    if part=1 then
     begin perform pay_stage(x,1,method,'RACE',gen_random_uuid());assert false;exception when unique_violation then null;end;
    else
     payment:=pay_stage(x,2,method,'GUARDIAN2',gen_random_uuid());
     claim_b:=payment;
    end if;
    perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
    assert finance_review_payment(payment,'Checked');
    perform set_config('request.jwt.claim.sub',a::text,true);
    select payable_minor/2 into amount from finance.orders where id=x;
    assert finance_settle_payment(payment,true,amount,'Confirmed');
   end loop;
   perform set_config('request.jwt.claim.sub',parent_id::text,true);
   assert family_balances(u,false)::text like '%'||claim_a::text||'%' and family_balances(u,false)::text not like '%'||claim_b::text||'%';
   assert jsonb_array_length(refund_items())=1;
   begin perform finance_request_refund(claim_b,1,gen_random_uuid(),'Other');assert false;exception when insufficient_privilege then null;end;
   request:=finance_request_refund(claim_a,1,gen_random_uuid(),'Partial refund');
   perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
   assert exists(select from jsonb_array_elements(refund_items()) j where j->>'recipient'=parent_id::text and j->>'claim'=claim_a::text);
   assert finance_approve_refund(request,'Confirmed');
   perform set_config('request.jwt.claim.sub',a::text,true);
   assert finance_settle_refund(request,request::text,'Partial payment');
   assert not finance_settle_refund(request,request::text,'Repeated');
   perform set_config('request.jwt.claim.sub',parent_id::text,true);
   begin perform finance_request_refund(claim_a,amount,gen_random_uuid(),'Exceeds remaining'); assert false;
   exception when invalid_parameter_value then assert sqlerrm='finance_refund_exceeds_balance';end;
   perform set_config('request.jwt.claim.sub',peer::text,true);
   request:=finance_request_refund(claim_b,amount,gen_random_uuid(),'Full installment');
   perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
   assert finance_approve_refund(request,'Approved');
   perform set_config('request.jwt.claim.sub',a::text,true);
   assert finance_settle_refund(request,request::text,'Full installment');
   assert not finance_settle_refund(request,request::text,'Replay');
   assert not exists(select from finance.entitlements where student in(parent_id,peer));
   raise sqlstate 'P9994';
  end;
 exception when sqlstate 'P9994' then null;end;
 for part in 1..2 loop
 foreach line in array array[x,y] loop
   perform set_config('request.jwt.claim.sub',u::text,true);
   request:=gen_random_uuid();
   if part=1 then
     begin perform pay_stage(line,2,method,'EARLY',request);assert false;exception when raise_exception then assert sqlerrm='previous_payment_required';end;
   end if;
   payment:=pay_stage(line,part,method,request::text,request);
   assert pay_stage(line,part,method,request::text,request)=payment;
   begin perform pay_stage(line,part,method,'OTHER',gen_random_uuid());assert false;exception when unique_violation then null;end;
   perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
   assert finance_review_payment(payment,'Reviewed');
   perform set_config('request.jwt.claim.sub',a::text,true);
   select payable_minor/2 into amount from finance.orders where id=line;
   begin perform finance_settle_payment(payment,true,amount+1,'Wrong');assert false;exception when invalid_parameter_value then null;end;
   assert finance_settle_payment(payment,true,amount,'Verified');
   assert not finance_settle_payment(payment,true,amount,'Replay');
 end loop;
 if part=1 then
   assert not exists(select from finance.entitlements where order_id in(x,y));
   assert review_paid_booking(b,jsonb_build_object(x,'{}'::jsonb,y,'{}'::jsonb));
   select ends_at into strict first_end from finance.entitlements where order_id=x;
   assert first_end=now()+interval '125 minutes';
   -- Simulate elapsed time on the isolated entitlement only, leaving the original term unchanged.
   update finance.entitlements set starts_at=now()-interval '2 days',ends_at=now()-interval '1 day',
     grace_ends_at=now()-interval '1 day' where order_id=x;
   assert (select not finance.access_allowed(student,course,group_id) from finance.entitlements where order_id=x);
   assert (select grace_ends_at=first_end from finance.entitlements where order_id=y);
 end if;
 end loop;
 assert (select finance.access_allowed(student,course,group_id) from finance.entitlements where order_id=x);
 assert (select ends_at>first_end from finance.entitlements where order_id=x);
 assert (select sum(amount_minor)=600 from finance.postings where order_id in(x,y) and kind='collection');
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert jsonb_array_length(student_installments(false)->0->'schedule')=4;
 assert jsonb_array_length(refund_items())=4;
 -- Change the group of the item that will be refunded later.
 select gen_random_uuid() into g;
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.learning_groups(id,teacher_id,course_id,name,weekday,starts_at_local,timezone,active,capacity,fee_minor)
 select g,l.teacher_id,l.course_id,'Replacement',4,'15:00',l.timezone,true,1,l.fee_minor from public.learning_groups l
 join finance.entitlements e on e.group_id=l.id where e.order_id=y;
 insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,group_id)
 select gen_random_uuid(),teacher_id,'Replacement',now()+interval '18 days',now()+interval '18 days 1 hour','scheduled',g from public.learning_groups where id=g;
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert jsonb_array_length(student_group_choices())>0;
 begin
   insert into public.guardian_links(guardian_id,student_id,guardian_access) values(md5('parent')::uuid,u,array['academic','requests']);
   perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
   assert jsonb_array_length(public.guardian_academic_options(u)->'moves')>0;
   if current_database()='guardian_move' then
     assert inet_server_addr()='127.0.0.1'::inet;
     create table public.move_fixture as select u as learner,md5('parent')::uuid as guardian,a as reviewer,
       y as item,g as destination,e.group_id as previous,e.course as subject,
       (select count(*) from finance.postings where order_id=y) as postings,
       (select group_id from finance.entitlements where order_id=x) as different
       from finance.entitlements e where e.order_id=y;
     return;
   end if;
   assert public.guardian_academic_request(u,'transfer',jsonb_build_object('item',y,'target',g),'Family move',gen_random_uuid());
   select id into strict request from liveschool_internal.operational_requests where resource=y and kind='transfer';
   assert not decide_operation(request,true,'Self');
   perform set_config('request.jwt.claim.sub',a::text,true);
   assert decide_operation(request,true,'Equivalent');
   assert exists(select from finance.entitlements where order_id=y and group_id=g and student=u);
   assert exists(select from public.group_members where group_id=g and student_id=u);
   raise sqlstate 'P9998';
 exception when sqlstate 'P9998' then null;end;
 assert request_group_change(y,g,gen_random_uuid(),'Move');
 assert not request_group_change(y,g,gen_random_uuid(),'Duplicate');
 select id into strict request from liveschool_internal.operational_requests where resource=y and kind='transfer';
 assert not decide_operation(request,true,'Not admin');
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert decide_operation(request,true,'Equivalent');
 assert not decide_operation(request,true,'Duplicate');
 assert exists(select from public.group_members where group_id=g and student_id=u);
 assert exists(select from finance.entitlements where order_id=y and group_id=g);
 assert (select sum(amount_minor)=600 from finance.postings where order_id in(x,y) and kind='collection');
 perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
 assert public.family_balances(u,false)='[]';
 insert into public.guardian_links(guardian_id,student_id,guardian_access) values(md5('parent')::uuid,u,array['finance']);
 assert public.family_balances(u,true)='[]';
 declare rows jsonb:=public.family_balances(u,false);
 begin
   assert jsonb_array_length(rows)=2;
   assert (select sum((i->>'paid')::bigint)=600 from jsonb_array_elements(rows) i);
   assert not exists(select from jsonb_array_elements(rows) i where i->'receipts'<>'[]' or i->>'remaining'<>'0' or i ? 'payer');
   assert not has_function_privilege('anon','public.family_balances(uuid,boolean)','execute');
 end;
 update public.guardian_links set guardian_access=array['finance','exports'] where student_id=u and guardian_id=md5('parent')::uuid;
 assert jsonb_array_length(public.family_balances(u,true))=2;
 for payment,amount in select id,installment_minor from finance.claims where order_id=y order by installment_no loop
   perform set_config('request.jwt.claim.sub',u::text,true);
   request:=finance_request_refund(payment,amount,gen_random_uuid(),'Refund stage');
   perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
   assert finance_approve_refund(request,'Reviewed installment');
   perform set_config('request.jwt.claim.sub',a::text,true);
   assert finance_settle_refund(request,request::text,'Verified settlement');
   assert not finance_settle_refund(request,request::text,'Replay settlement');
 end loop;
 assert exists(select from finance.entitlements where order_id=x and revoked_at is null);
 assert exists(select from finance.entitlements where order_id=y and revoked_at is not null);
 assert not exists(select from public.group_members where group_id=g and student_id=u);
 perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
 assert exists(select from jsonb_array_elements(public.family_balances(u,true)) entry where entry->>'refunded'<>'0' and entry->>'remaining'='0');
end $$;
\if :{?stage_race}
commit;
\else
rollback;
\endif
select 'PASS staged payment, replay, amount check and entitlement extension';
