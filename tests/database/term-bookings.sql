begin;
\ir auto-group-setup.sql
do $$ declare t uuid:=md5('teacher')::uuid; a uuid:=md5('admin')::uuid; u uuid:=md5('student')::uuid; o uuid:=md5('bundle')::uuid;
 g uuid:=md5('group')::uuid; k uuid; req uuid:=gen_random_uuid(); q jsonb; config jsonb;
begin
 insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,group_id)
 values(gen_random_uuid(),t,'Delivered',now()-interval '2 hours',now()-interval '1 hour','completed',g),
 (gen_random_uuid(),t,'Coming',now()+interval '1 day',now()+interval '25 hours','scheduled',g),
 (gen_random_uuid(),t,'Cancelled',now()+interval '2 days',now()+interval '49 hours','cancelled',g);
 config:=jsonb_build_array(jsonb_build_object('offer',o,'policy','hybrid','path','1100','minimum','100','content','100'));
 perform set_config('request.jwt.claim.sub',t::text,true);
 begin perform publish_term('Autumn','T1',config,0,200);assert false;exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 -- Separate trials keep the offer available for the final checkout.
 begin
   k:=publish_term('Fixed','T1',jsonb_build_array(jsonb_build_object('offer',o,'policy','fixed','minimum',0)),0,0);
   perform set_config('request.jwt.claim.sub',u::text,true);
   assert quote_term(k,'single',array[o])->>'total'='200';
   raise exception using errcode='P9001';
 exception when sqlstate 'P9001' then null; end;
 begin
   k:=publish_term('Proportional','T1',jsonb_build_array(jsonb_build_object('offer',o,'policy','proportional','path',1200,'minimum',700)),0,0);
   perform set_config('request.jwt.claim.sub',u::text,true);
   assert quote_term(k,'term',array[gen_random_uuid()])->>'total'='700';
   raise exception using errcode='P9001';
 exception when sqlstate 'P9001' then null; end;
 begin
   k:=publish_term('Half','T1',jsonb_build_array(jsonb_build_object('offer',o,'policy','proportional','path',1100,'minimum',0)),0,0);
   perform set_config('request.jwt.claim.sub',u::text,true);
   perform quote_term(k,'single',array[o]);
   assert false;
 exception when raise_exception then assert sqlerrm='half_pound_review';end;
 k:=publish_term('Autumn','T1',config,0,200);
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert jsonb_array_length(term_catalog())=1;
 q:=quote_term(k,'term','{}');
 assert q->>'total'='500' and q#>>'{lines,0,n}'='2' and q#>>'{lines,0,r}'='1';
 assert quote_term(k,'single',array[o])->>'total'='600';
 begin
   insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,group_id)
   values(gen_random_uuid(),t,'New session',now()+interval '3 days',now()+interval '73 hours','scheduled',g);
   perform accept_term(k,'term','{}',req,q);
   assert false;
 exception when raise_exception then assert sqlerrm='stale_quote';end;
 begin perform accept_term(k,'term','{}',req,q||'{"total":"0"}');assert false;exception when raise_exception then assert sqlerrm='stale_quote';end;
 assert accept_term(k,'term','{}',req,q)=req;
 assert accept_term(k,'term','{}',req,q)=req;
 assert (select count(*)=1 and max(payable_minor)=500 from finance.orders where student=u);
 begin perform finance_place_order(o,u,gen_random_uuid());assert false;exception when raise_exception then assert sqlerrm='use_term_booking';end;
 perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
 begin perform finance_cancel_order((select order_id from finance.booking_items where booking=req),'Other');
 assert false;exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert finance_cancel_order((select order_id from finance.booking_items where booking=req),'Change term');
 assert not finance_cancel_order((select order_id from finance.booking_items where booking=req),'Retry');
 assert exists(select from finance_my_orders() where subscription_state='cancelled');
end $$;
rollback;
select 'PASS authenticated term quotes, schedule, discount and retry';
