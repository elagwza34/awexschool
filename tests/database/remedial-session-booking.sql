begin;
\ir auto-group-setup.sql
do $$
declare r uuid:=md5('class')::uuid; u uuid:=md5('student')::uuid; a uuid:=md5('admin')::uuid;
 c uuid:=md5('c')::uuid; price uuid; req uuid:=gen_random_uuid(); x uuid:=gen_random_uuid();
 y uuid:=gen_random_uuid(); z uuid:=gen_random_uuid(); head uuid; payment uuid; method uuid:=gen_random_uuid();
begin
 insert into finance.methods(id,kind,account_scope,label,instructions,enabled) values(method,'cash','Fixture','Fixture','Fixture',true);
 insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,remedial_class_id)
 select id,md5('teacher')::uuid,'Support',now()+n*interval '1 day',now()+n*interval '1 day'+interval '1 hour','scheduled',r
 from unnest(array[x,y,z]) with ordinality q(id,n);
 perform set_config('request.jwt.claim.sub',u::text,true);
 begin perform publish_session_price(c,r,2500,30,'Pricing');assert false;exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 price:=publish_session_price(c,r,2500,30,'Approved unit');
 perform public.remedial_member(r,u,true);
 perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
 assert remedial_booking_options(r) is null;
 begin perform book_remedial_sessions(r,price,array[x],req);assert false;exception when raise_exception then assert sqlerrm='sessions_unavailable';end;
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert jsonb_array_length(remedial_booking_options(r)->'sessions')=3;
 begin perform book_remedial_sessions(r,price,array[x,x],req);assert false;exception when invalid_parameter_value then null;end;
 assert book_remedial_sessions(r,price,array[x,y],req)=req;
 assert book_remedial_sessions(r,price,array[y,x],req)=req;
 assert jsonb_array_length(remedial_booking_options(r)->'sessions')=1;
 assert not finance.session_entitled(u,r,x);
 select distinct first_paid_item into strict head from booking_payment_summary() where total_minor='5000';
 payment:=finance_submit_payment(head,method,'SUPPORT',gen_random_uuid());
 perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
 assert finance_review_payment(payment,'Reviewed');
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin
   update public.class_sessions set status='cancelled' where id=y;
   perform finance_settle_payment(payment,true,5000,'Confirmed');assert false;
 exception when raise_exception then assert sqlerrm='session_reconciliation_required';end;
 assert not exists(select from finance.postings where kind='collection');
 assert finance_settle_payment(payment,true,5000,'Confirmed');
 assert (select count(*)=2 from finance.entitlements where student=u);
 perform set_config('fixture.sessions',array[x,y,z]::text,true);
end $$;
-- Access starts at the actual confirmation timestamp, after the preceding statement began.
do $$
declare ids uuid[]:=current_setting('fixture.sessions')::uuid[];
 x uuid:=ids[1]; y uuid:=ids[2]; z uuid:=ids[3]; r uuid:=md5('class')::uuid;
 c uuid:=md5('c')::uuid;u uuid:=md5('student')::uuid; refund uuid; paid uuid;
begin
 assert finance.session_entitled(u,r,x) and finance.session_entitled(u,r,y);
 assert not finance.session_entitled(u,r,z);
 assert not finance.access_allowed(u,c,null);
 insert into finance.delegations values(md5('admin')::uuid,c,'refunds'),(md5('reviewer')::uuid,c,'refunds');
 select h.id into strict paid from finance.claims h join finance.orders o on o.id=h.order_id where o.terms->>'session'=x::text;
 perform set_config('request.jwt.claim.sub',u::text,true);
 refund:=finance_request_refund(paid,2500,gen_random_uuid(),'Review cancellation');
 perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
 assert finance_approve_refund(refund,'Authorized');
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 assert finance_settle_refund(refund,'SESSION-01','Evidence matched');
 assert not finance.session_entitled(u,r,x);
 assert finance.session_entitled(u,r,y);
 assert not finance.session_entitled(u,r,z);
end $$;
rollback;
select 'PASS two prepaid remedial sessions, same receipt, no third session or course access';
