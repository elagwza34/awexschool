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
update public.teacher_profiles set onboarding_details='{"grades":["p2"]}' where user_id=md5('teacher')::uuid;
\if :{?connected_qa}
do $$
declare r uuid:=md5('class')::uuid; a uuid:=md5('admin')::uuid;
begin
 assert current_database()='qa85_connected';
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 assert teacher_propose_remedial(r,'QA85 Math support','p2','group','QA85 practice','Math skills',current_date,current_date+30)=r;
 assert not exists(select from public.remedial_memberships where class_id=r);
 begin perform remedial_transition(r,'scheduled'); raise exception 'self approval';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert exists(select from account_roles where user_id=a and role_code='admin');
 insert into public.remedial_permissions values(a,'edit');
 perform remedial_transition(r,'scheduled');
 begin perform remedial_transition(r,'active'); raise exception 'missing pair allowed';
 exception when raise_exception then assert sqlerrm='required_assessment_pair'; end;
 assert exists(select from public.remedial_classes where id=r and status='scheduled');
end $$;
\else
insert into public.remedial_classes(id,name,description,objectives,grade_id,subject_id,teacher_id,starts_on,ends_on,capacity,status)
 values(md5('class')::uuid,'Math support','','','p2','math',md5('teacher')::uuid,current_date,current_date+30,1,'active');
\endif
insert into public.remedial_permissions values(md5('admin')::uuid,'members');
update public.courses set track='arabic' where id=md5('c')::uuid;
insert into public.learning_groups(id,teacher_id,course_id,name,weekday,starts_at_local,timezone,active,capacity)
 values(md5('group')::uuid,md5('teacher')::uuid,md5('c')::uuid,'Original',1,'12:00','Africa/Cairo',true,1);
insert into finance.offers(id,course,group_id,title,kind,price_minor,duration_days,available_from,published_at)
 values(md5('bundle')::uuid,md5('c')::uuid,md5('group')::uuid,'Bundle','single',200,30,now(),now());
