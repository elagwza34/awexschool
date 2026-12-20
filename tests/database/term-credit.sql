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
 k:=publish_upgradeable_term('Test schedule','T3',items,0,0,240);
 perform set_config('request.jwt.claim.sub',u::text,true);

 q:=student_term_quote(k,'single',array[o]); b:=(q->>'request')::uuid;
 assert accept_term(k,'single',array[o],b,q->'quote')=b;
 select order_id into strict x from finance.booking_items where booking=b;
 select id into method from finance.methods where enabled limit 1;
 payment:=finance_submit_payment(x,method,'TEST-UPGRADE',request);
 perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
 assert finance_review_payment(payment,'Reviewed');
 perform set_config('request.jwt.claim.sub',a::text,true);
 select payable_minor into amount from finance.orders where id=x;
 assert finance_settle_payment(payment,true,amount,'Verified');
 assert review_paid_booking(b,jsonb_build_object(x,'{}'::jsonb));
 perform set_config('request.jwt.claim.sub',u::text,true);
 request:=finance_request_refund(payment,100,gen_random_uuid(),'Partial refund before upgrade');
 begin perform student_term_quote(k,'upgrade','{}');assert false;exception when raise_exception then assert sqlerrm='credit_review_required';end;
 perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
 assert finance_approve_refund(request,'Approve partial');
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert finance_settle_refund(request,'PARTIAL-UPGRADE','Confirmed partial');
 perform set_config('request.jwt.claim.sub',u::text,true);
 q:=student_term_quote(k,'upgrade','{}'); b:=(q->>'request')::uuid;
 assert (q->'quote'->>'total')::bigint=600-amount+100;
 assert accept_term(k,'upgrade','{}',b,q->'quote')=b;
 assert accept_term(k,'upgrade','{}',b,q->'quote')=b;
 assert (select count(*)=1 from finance.credit_uses where source_order=x);
 select order_id into strict y from finance.booking_items where booking=b;
 assert y<>x;
 begin perform student_term_quote(k,'upgrade','{}');assert false;exception when raise_exception then assert sqlerrm='credit_review_required';end;
 assert finance_cancel_order(y,'Cancelled before payment');
 assert exists(select from finance.credit_uses where source_order=x and released is not null);
 assert exists(select from finance.entitlements where order_id=x and revoked_at is null);
end $$;
rollback;
select 'PASS upgrade credit, preserved membership and cancellation';
