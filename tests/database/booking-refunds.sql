begin;
\ir auto-group-setup.sql
do $$ declare u uuid:=md5('student')::uuid; a uuid:=md5('admin')::uuid; b uuid:=md5('reviewer')::uuid;
 c uuid:=md5('c')::uuid; g uuid:=md5('group')::uuid; x uuid; k uuid; r uuid; token uuid:=gen_random_uuid();
begin
 assert not has_function_privilege('anon','public.refund_items()','execute');
 insert into finance.delegations values(a,c,'refunds'),(b,c,'refunds');
 perform set_config('request.jwt.claim.sub',u::text,true);
 x:=finance_place_order(md5('bundle')::uuid,u,gen_random_uuid());
 insert into finance.claims(request_id,order_id,submitted_by,reference_code,state,confirmed_at)
 values(gen_random_uuid(),x,u,'first','confirmed',now()) returning id into k;
 insert into course_enrollments(course_id,requester_id,student_id,status) values(c,u,u,'active');
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert approve_group_order(x)=g;
 assert exists(select from finance.issued_seats where order_id=x);
 perform set_config('request.jwt.claim.sub',u::text,true);
 r:=finance_request_refund(k,100,token,'Requested');
 assert finance_request_refund(k,100,token,'Requested')=r;
 begin perform finance_request_refund(k,101,gen_random_uuid(),'Exceeds'); assert false;exception when invalid_parameter_value then null;end;
 begin perform reject_refund(r,'Deny'); assert false;exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
 assert refund_items()='[]'::jsonb;
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert reject_refund(r,'Invalid');
 assert not reject_refund(r,'Retry');
 for i in 1..2 loop
   perform set_config('request.jwt.claim.sub',u::text,true);
   r:=finance_request_refund(k,100,gen_random_uuid(),'Partial');
   perform set_config('request.jwt.claim.sub',a::text,true);
   assert finance_approve_refund(r,'Verified');
   begin perform finance_settle_refund(r,'SELF','Denied'); assert false;exception when insufficient_privilege then null;end;
   perform set_config('request.jwt.claim.sub',b::text,true);
   assert finance_settle_refund(r,'PROOF-'||i,'Confirmed');
   assert not finance_settle_refund(r,'PROOF-'||i,'Retry');
   assert exists(select from public.group_members where group_id=g and student_id=u)=(i=1);
 end loop;
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert refund_items()#>>'{0,remaining}'='0';
 assert exists(select from finance_my_orders() where id=x and subscription_state='refunded');
 assert (select sum(amount_minor)=-200 from finance.postings where order_id=x and kind='refund');
end $$;
rollback;
select 'PASS scoped refund approval, rejection, partial refund, final seat release and replay';
