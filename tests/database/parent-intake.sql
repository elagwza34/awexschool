begin;
\ir auto-group-setup.sql
do $$ declare s uuid:=md5('student')::uuid; p uuid:=md5('new-parent')::uuid;
 a uuid:=md5('admin')::uuid; u uuid:=md5('other')::uuid; k uuid; l uuid;
begin
 assert current_database()='reporting024';
 insert into auth.users values(p,'new-parent@fixture.test',now());
 insert into public.profiles values(p,'New parent','active');
 insert into public.account_roles values(p,'parent');
 assert not has_function_privilege('anon','public.submit_family_intake(text,text,boolean)','execute');
 assert not has_table_privilege('authenticated','liveschool_internal.family_intake','select');
 perform set_config('request.jwt.claim.sub',s::text,true);
 set local role authenticated;
 assert public.submit_family_intake('student@fixture.test','relative',false) is null;
 perform set_config('request.jwt.claim.sub',p::text,true);
 k:=public.submit_family_intake('student@fixture.test','relative',false);
 assert k is not null and k=public.submit_family_intake('STUDENT@fixture.test','relative',false);
 assert not exists(select from public.pending_family_intakes());
 assert not public.approve_family_intake(k,s,'checked',true);
 assert not public.reject_family_intake(k,'invalid');
 assert public.family_requests()->'links'='[]'::jsonb;
 assert public.guardian_day_summary(s) is null;
 l:=public.submit_family_intake('new@fixture.test','relative',true);
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert not exists(select from public.family_intake_details());
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert exists(select from public.pending_family_intakes() where id=k);
 assert not public.approve_family_intake(k,u,'checked',true);
 assert not public.approve_family_intake(k,s,'checked',false);
 assert public.reject_family_intake(l,'not verified');
 assert not public.review_scoped_family_link(k,s,'checked',array['invalid']);
 assert public.review_scoped_family_link(k,s,'checked',array['academic']);
 assert not public.approve_family_intake(k,s,'checked',true);
 perform set_config('request.jwt.claim.sub',p::text,true);
 assert jsonb_array_length(public.family_requests()->'links')=1;
 assert public.guardian_day_summary(s)->>'today'='0';
 assert public.guardian_day_summary(s)->>'rate' is null;
 assert public.guardian_day_summary(u) is null;
end $$;
reset role;
insert into public.guardian_links(guardian_id,student_id) values(md5('parent')::uuid,md5('other')::uuid);
update public.learning_groups set capacity=2 where id=md5('group')::uuid;
insert into finance.offers(id,course,group_id,title,kind,price_minor,duration_days,available_from,published_at)
 values(md5('family')::uuid,md5('c')::uuid,md5('group')::uuid,'Family','single',200,30,now(),now());
do $$ begin assert not has_table_privilege('authenticated','finance.sibling_rules','select');end $$;
do $$ declare q jsonb; req uuid:=gen_random_uuid(); lines jsonb; ids uuid[];
begin
 perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
 set local role authenticated;
 lines:=jsonb_build_array(jsonb_build_object('student',md5('student')::uuid,'offer',md5('family')::uuid,'price','200'));
 begin
  perform public.place_family_cart(req,lines||jsonb_set(lines,'{0,price}','201'));
  assert false;
 exception when raise_exception then assert sqlerrm='stale_cart';end;
 lines:=lines||jsonb_set(lines,'{0,student}',to_jsonb(md5('other')::uuid));
 begin

  assert not has_function_privilege('anon','public.checkout_family_quote(uuid,jsonb,jsonb)','execute');
  assert public.family_cart_quote(lines||lines) is null;
  q:=public.family_cart_quote(lines);
  assert q->0->>'net'='200';
  assert not public.configure_sibling_rule(0,'{}',2,0,null,'denied');
  perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
  assert public.configure_sibling_rule(0,array[md5('family')::uuid],2,100,now()+interval '1 day','QA cart');
  assert not public.configure_sibling_rule(0,'{}',2,0,null,'stale');
  perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
  begin
   perform public.checkout_family_quote(req,lines,q);
   assert false;
  exception when raise_exception then assert sqlerrm='stale_cart';end;
  assert public.family_cart_quote(lines-1)->0->>'discount'='0';
  q:=public.family_cart_quote(lines);
  assert q->0->>'net'='100' and q->1->>'net'='100';
  ids:=public.checkout_family_quote(req,lines,q);
  assert cardinality(ids)=2 and public.checkout_family_quote(req,lines,q)=ids;
  reset role;
  assert (select sum(payable_minor)=200 and sum(discount_minor)=200 from finance.orders where id=any(ids));
  assert not exists(select from finance.coupons where restricted_payer=md5('parent')::uuid and enabled);
  update public.guardian_links set guardian_access='{}' where guardian_id=md5('parent')::uuid and student_id=md5('other')::uuid;
  set local role authenticated;
  assert public.family_cart_quote(lines) is null;
  begin
   perform public.checkout_family_quote(req,lines,q);
   assert false;
  exception when insufficient_privilege then null;end;
  perform set_config('request.jwt.claim.sub',md5('new-parent')::uuid::text,true);
  assert public.family_cart_quote(lines) is null;
  begin
   perform public.checkout_family_quote(req,lines,q);
   assert false;
  exception when insufficient_privilege then null;end;
  raise sqlstate 'P9998';
 exception when sqlstate 'P9998' then null;end;
 ids:=public.place_family_cart(req,lines);
 assert cardinality(ids)=2 and ids[1]<>ids[2] and public.place_family_cart(req,lines)=ids;
 assert public.guardian_order_actions() ?& ids::text[];
 reset role;
 assert (select count(distinct student)=2 from finance.orders where id=any(ids) and payer=md5('parent')::uuid);
 set local role authenticated;
 perform set_config('request.jwt.claim.sub',md5('new-parent')::uuid::text,true);
 begin
  assert public.guardian_order_actions()='{}'::jsonb;
  assert public.family_requests()::text not like '%'||md5('parent')::uuid::text||'%';
  perform public.place_family_cart(req,lines);
  assert false;
 exception when raise_exception then assert sqlerrm='invalid_cart';end;
end $$;
rollback;
