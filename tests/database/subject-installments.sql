begin;
do $$ declare
 a uuid:=md5('admin')::uuid; u uuid:=md5('other')::uuid; r record; g uuid; o uuid; items jsonb:='[]';
 k uuid; b uuid; q jsonb; x uuid; y uuid; method uuid; request uuid:=gen_random_uuid();
 payment uuid; line uuid; plan jsonb; slot int:=0; amount bigint;
begin
 perform set_config('request.jwt.claim.sub',a::text,true);
 for r in select distinct on (course_id) * from public.learning_groups where active order by course_id limit 2 loop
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
 q:=student_term_quote(k,'term','{}'); b:=(q->>'request')::uuid;
 assert accept_term(k,'term','{}',b,q->'quote')=b;
 select first_paid_item,order_id into strict x,y from booking_payment_summary() where booking=b and first_paid_item<>order_id;
 select id into method from finance.methods where enabled limit 1;
 plan:=jsonb_build_array(jsonb_build_object('id',x,'due',now()+interval '1 hour'),jsonb_build_object('id',y,'due',now()+interval '2 hours'));
 begin perform publish_subject_plan(b,plan,10);assert false;exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert jsonb_array_length(student_installments(true))=1;
 begin perform publish_subject_plan(b,plan,300);assert false;exception when raise_exception then assert sqlerrm='invalid_schedule';end;
 assert publish_subject_plan(b,plan,10);
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert jsonb_array_length(student_installments(false))=1;
 begin perform pay_subject_installment(y,method,'EARLY',request);assert false;exception when raise_exception then assert sqlerrm='previous_payment_required';end;
 foreach line in array array[x,y] loop
   request:=gen_random_uuid();
   payment:=pay_subject_installment(line,method,line::text,request);
   assert pay_subject_installment(line,method,line::text,request)=payment;
   begin perform pay_subject_installment(line,method,'OTHER',gen_random_uuid());assert false;exception when unique_violation then null;end;
   perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
   assert finance_review_payment(payment,'Reviewed');
   perform set_config('request.jwt.claim.sub',a::text,true);
   select payable_minor into amount from finance.orders where id=line;
   assert finance_settle_payment(payment,true,amount,'Verified');
   assert not exists(select from finance.entitlements where order_id in(x,y));
   perform set_config('request.jwt.claim.sub',u::text,true);
 end loop;
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert review_paid_booking(b,jsonb_build_object(x,'{}'::jsonb,y,'{}'::jsonb));
 assert (select count(*)=2 from finance.entitlements where order_id in(x,y));
 assert (select sum(amount_minor)=600 from finance.postings where order_id in(x,y) and kind='collection');
end $$;
rollback;
select 'PASS two installments, confirmation, replay, activation and allocation';
