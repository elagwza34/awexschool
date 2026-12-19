\ir auto-group-setup.sql
do $$ declare t uuid:=md5('second teacher')::uuid; a uuid:=md5('admin')::uuid; b uuid:=md5('reviewer')::uuid;
 u uuid:=md5('student')::uuid; e uuid:=gen_random_uuid(); c uuid; g uuid:=gen_random_uuid(); o uuid:=gen_random_uuid();
 k uuid; q jsonb; req uuid:=gen_random_uuid(); method uuid:=gen_random_uuid();
 x uuid; y uuid;
begin
 insert into auth.users values(t,'second@fixture.test',now());
 insert into public.profiles values(t,'Second','active');
 insert into public.account_roles values(t,'teacher');
 insert into public.subjects values('science');
 insert into public.teacher_profiles(user_id,subject_id,onboarding_details) values(t,'science','{"grades":["p2"]}');
 perform set_config('request.jwt.claim.sub',t::text,true);
 c:=save_course_edition(e,null,'p2','arabic','Science','Details','[{"title":"One","lessons":[{"title":"First","body":"A"}]}]',true);
 insert into finance.delegations values(a,c,'offers'),(a,c,'confirm');
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert decide_course_edition(e,'approve','Approved');
 assert decide_course_edition(e,'publish');
 insert into finance.managed_courses values(c,now(),a) on conflict do nothing;
 insert into public.learning_groups(id,teacher_id,course_id,name,weekday,starts_at_local,timezone,active,capacity)
 values(g,t,c,'Science',2,'10:00','Africa/Cairo',true,10);
 insert into finance.offers(id,course,group_id,title,kind,price_minor,duration_days,available_from,published_at)
 values(o,c,g,'Science','single',400,30,now(),now());
 insert into finance.methods(id,kind,account_scope,label,instructions,enabled) values(method,'cash','Fixture','Fixture','Fixture',true);
 insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,group_id)
 select gen_random_uuid(),teacher_id,'Future',now()+interval '1 day',now()+interval '25 hours','scheduled',id
 from public.learning_groups where id in(g,md5('group')::uuid);
 k:=publish_term('Full','T1',jsonb_build_array(
   jsonb_build_object('offer',md5('bundle')::uuid,'policy','fixed','minimum',0),
   jsonb_build_object('offer',o,'policy','fixed','minimum',0)),300,300);
 perform set_config('request.jwt.claim.sub',u::text,true);
 q:=quote_term(k,'multi',array[o,md5('bundle')::uuid]);
 assert q->>'total'='300' and quote_term(k,'term','{}')->>'total'='300';
 assert accept_term(k,'multi',array[o,md5('bundle')::uuid],req,q)=req;
 select first_paid_item,order_id into strict x,y from booking_payment_summary() where first_paid_item<>order_id and total_minor='300';
 perform set_config('fixture.first_item',x::text,false);
 perform set_config('fixture.second_item',y::text,false);
 perform set_config('fixture.method',method::text,false);
 perform set_config('fixture.science',c::text,false);
end $$;
