begin;
insert into auth.users select md5(r)::uuid,r||'@fixture.test',now() from unnest(array['student','parent','teacher','admin','reviewer','other']) r;
insert into public.profiles select id,'Fixture','active' from auth.users where email like '%@fixture.test';
insert into public.account_roles select id,case split_part(email,'@',1) when 'reviewer' then 'admin' when 'other' then 'student' else split_part(email,'@',1) end from auth.users where email like '%@fixture.test';
insert into public.grades values('p2','stage');
insert into public.subjects values('math');
insert into public.teacher_profiles(user_id,subject_id) values(md5('teacher')::uuid,'math');
insert into public.guardian_links values(md5('parent')::uuid,md5('student')::uuid);
do $$ begin assert exists(select from public.courses where id=md5('c')::uuid and status='published' and title='Math'); end $$;
insert into finance.managed_courses values(md5('c')::uuid,now(),md5('admin')::uuid);
insert into finance.delegations select md5('admin')::uuid,md5('c')::uuid,p from unnest(array['offers','confirm']) p;
insert into finance.delegations values(md5('reviewer')::uuid,md5('c')::uuid,'review');
insert into public.remedial_classes(id,name,description,objectives,grade_id,subject_id,teacher_id,starts_on,ends_on,capacity,status)
 values(md5('class')::uuid,'Math support','','','p2','math',md5('teacher')::uuid,current_date,current_date+30,1,'active');
insert into public.remedial_permissions values(md5('admin')::uuid,'members');
update public.teacher_profiles set onboarding_details='{"grades":["p2"]}' where user_id=md5('teacher')::uuid;
insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,remedial_class_id)
 values(md5('session')::uuid,md5('teacher')::uuid,'Session',now()+interval '14 minutes',now()+interval '1 hour','scheduled',md5('class')::uuid);
insert into public.session_meetings values(md5('session')::uuid,'https://meet.google.com/abc-defg-hij');
insert into public.learning_groups(id,teacher_id,course_id,active) values(md5('group')::uuid,md5('teacher')::uuid,md5('c')::uuid,true);
insert into finance.offers(id,course,group_id,title,kind,price_minor,duration_days,available_from,published_at)
 select md5(x)::uuid,md5('c')::uuid,case when x='bundle' then md5('group')::uuid end,'Example','single',200,30,now(),now() from unnest(array['bundle','book']) x;
set local role authenticated;
do $$ declare a uuid:=md5('teacher')::uuid; s uuid:=md5('student')::uuid; room uuid:=gen_random_uuid(); begin
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert public.class_session_join_url(md5('session')::uuid) is not null;
 assert teacher_propose_remedial(room,'Math','p2','individual','Plan','Goals',current_date,current_date+1)=room;
 begin perform teacher_propose_remedial(gen_random_uuid(),'Math','other','group','Plan','Goals',current_date,current_date+1);
 assert false; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',s::text,true);
 assert public.class_session_join_url(md5('session')::uuid) is null;
 assert not exists(select from public.remedial_classes where id=room);
 assert jsonb_array_length(public.finance_catalog()->'offers')=1;
 begin perform public.finance_place_order(md5('book')::uuid,s,gen_random_uuid()); assert false;
 exception when invalid_parameter_value then assert sqlerrm='standalone_course_disabled'; end;
 perform public.finance_place_order(md5('bundle')::uuid,s,gen_random_uuid());
 begin perform public.finance_place_order(md5('bundle')::uuid,s,gen_random_uuid()); assert false;
 exception when invalid_parameter_value then assert sqlerrm='existing_group_subscription'; end;
end $$;
reset role;
do $$ declare s uuid:=md5('student')::uuid; c uuid:=md5('c')::uuid; g uuid:=md5('group')::uuid; begin
 insert into finance.entitlements(order_id,student,course,group_id,starts_at,ends_at,grace_ends_at)
 select id,s,c,g,now()-interval '1 day',now()+interval '1 day',now()+interval '1 day' from finance.orders where student=s and group_id=g;
 assert not finance.access_allowed(s,c,null);
 perform set_config('request.jwt.claim.sub',s::text,true);
 assert not public.finance_learning_access(c);
 insert into public.group_members(group_id,student_id) values(g,s);
 assert finance.access_allowed(s,c,null);
 assert public.finance_learning_access(c);
 perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
 assert not public.finance_learning_access(c);
 perform set_config('request.jwt.claim.sub',s::text,true);
 update finance.entitlements set suspended_at=now() where student=s;
 assert not finance.access_allowed(s,c,null);
 assert not public.finance_learning_access(c);
end $$;
rollback;
