begin;
\ir booking-collection-setup.sql
do $$
declare
 x uuid:=current_setting('fixture.first_item')::uuid; y uuid:=current_setting('fixture.second_item')::uuid;
 u uuid:=md5('student')::uuid; a uuid:=md5('admin')::uuid; payment uuid; basket uuid; token uuid:=gen_random_uuid();
 slots jsonb:=jsonb_build_object(x,'{}'::jsonb,y,'{}'::jsonb);
begin
 select booking into strict basket from finance.booking_items where order_id=x;
 perform set_config('request.jwt.claim.sub',u::text,true);
 begin perform review_paid_booking(basket,slots);assert false;exception when insufficient_privilege then null;end;
 payment:=finance_submit_payment(x,current_setting('fixture.method')::uuid,'TEST-PAID',token);
 assert finance_submit_payment(x,current_setting('fixture.method')::uuid,'TEST-PAID',token)=payment;
 assert not exists(select from finance.postings where order_id in(x,y));
 assert not exists(select from finance.entitlements where order_id in(x,y));
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin perform review_paid_booking(basket,slots);assert false;exception when raise_exception then assert sqlerrm='payment_reconciliation_required';end;
 assert not exists(select from course_enrollments where student_id=u);
 perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
 insert into finance.delegations values(md5('reviewer')::uuid,current_setting('fixture.science')::uuid,'review');
 assert finance_review_payment(payment,'Checked');
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert finance_settle_payment(payment,true,300,'Matched');
 assert not finance_settle_payment(payment,true,300,'Replayed callback');
 assert (select count(*)=2 and sum(amount_minor)=300 from finance.postings where order_id in(x,y) and kind='collection');
 assert not exists(select from finance.entitlements where order_id in(x,y));
 assert jsonb_array_length(group_allocation_queue()->'orders')=2;
 begin perform review_paid_booking(basket,slots-x::text);assert false;exception when invalid_parameter_value then null;end;
 begin
   insert into course_enrollments(course_id,student_id,requester_id,status) values(md5('c')::uuid,u,u,'declined');
   begin perform review_paid_booking(basket,slots);assert false;exception when raise_exception then assert sqlerrm='enrollment_review_required';end;
   assert not exists(select from group_members where student_id=u);
   raise exception using errcode='P9001';
 exception when sqlstate 'P9001' then null;end;
 assert review_paid_booking(basket,slots);
 assert review_paid_booking(basket,slots);
 assert (select count(*)=2 from course_enrollments where student_id=u and reviewed_by=a and reviewed_at is not null and status='active');
 assert (select count(*)=2 from group_members where student_id=u);
 assert (select count(*)=2 from finance.entitlements where student=u and revoked_at is null);
 assert jsonb_array_length(group_allocation_queue()->'orders')=0;
end $$;
\if :{?connected_qa}
commit;
\else
rollback;
\endif
select 'PASS booking review from payment to eligibility and two isolated entitlements';
