begin;
do $$ declare
 u uuid:=md5('other')::uuid; g uuid:=md5('group')::uuid; a uuid:=md5('admin')::uuid;
 o uuid:=gen_random_uuid(); k uuid; q jsonb; req uuid; item uuid; method uuid;
begin
 insert into finance.offers(id,course,group_id,title,kind,price_minor,duration_days,available_from,published_at)
 values(o,md5('c')::uuid,g,'Reserved','single',200,30,now(),now());
 perform set_config('request.jwt.claim.sub',a::text,true);
 k:=publish_reserved_term('Reserved','T2',jsonb_build_array(jsonb_build_object('offer',o,'policy','fixed','minimum',0)),0,0,15);
 perform set_config('request.jwt.claim.sub',u::text,true);
 q:=student_term_quote(k,'single',array[o]); req:=(q->>'request')::uuid;
 assert q->>'minutes'='15';
 begin perform accept_term(k,'single',array[o],gen_random_uuid(),q->'quote');assert false;
 exception when raise_exception then assert sqlerrm='quote_expired',sqlerrm; end;
 begin perform accept_term(k,'single',array[o],req,q->'quote');assert false;
 exception when raise_exception then assert sqlerrm='seat_unavailable',sqlerrm; end;
 update public.learning_groups set capacity=2 where id=g;
 assert accept_term(k,'single',array[o],req,q->'quote')=req;
 assert accept_term(k,'single',array[o],req,q->'quote')=req;
 assert liveschool_internal.learning_group_seats_used(g)=2;
 assert (select available from student_term_holds() where booking=req);
 begin
   update public.group_join_requests set status='approved',reviewed_by=a,reviewed_at=now() where student_id=u and group_id=g;
   assert false;
 exception when raise_exception then assert sqlerrm='booking_review_required',sqlerrm; end;
 select order_id into strict item from finance.booking_items where booking=req;
 select id into method from finance.methods where enabled limit 1;
 begin
   update public.group_join_requests set expires_at=now()-interval '1 minute' where student_id=u and group_id=g;
   assert liveschool_internal.learning_group_seats_used(g)=1;
   begin perform finance_submit_payment(item,method,'EXPIRED-TEST',gen_random_uuid());assert false;
   exception when raise_exception then assert sqlerrm='seat_expired',sqlerrm; end;
   raise exception using errcode='P9001';
 exception when sqlstate 'P9001' then null; end;
 begin
   perform set_config('request.jwt.claim.sub',a::text,true);
   assert not exists(select from student_term_holds());
   perform set_config('request.jwt.claim.sub',u::text,true);
   assert finance_submit_payment(item,method,'HOLD-TEST',gen_random_uuid()) is not null;
   raise exception using errcode='P9001';
 exception when sqlstate 'P9001' then null; end;
 assert finance_cancel_order(item,'Changed timetable');
 assert liveschool_internal.learning_group_seats_used(g)=1;
 assert not has_table_privilege('authenticated','finance.term_quotes','select');
 assert not has_function_privilege('anon','public.student_term_quote(uuid,text,uuid[])','execute');
end $$;
rollback;
select 'PASS student term holds, capacity, expiry, payment and cancellation';
