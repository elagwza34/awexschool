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
set local role authenticated;
do $$ declare s uuid:=md5('session')::uuid; k uuid;
begin
 perform set_config('request.jwt.claim.sub',md5('student')::uuid::text,true);
 assert not request_session_change(s,'cancel','No');
 assert teacher_export('print',null,null,null,null) is null;
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 assert not request_session_change(s,'absence','Late');
 assert request_session_change(s,'emergency','Emergency');
 assert not request_session_change(s,'cancel','Duplicate');
 k:=(session_change_list(false)->0->>'id')::uuid;
 assert k is not null and not review_session_request(k,'cancel','Self');
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 assert session_change_list(true)->0->>'kind'='emergency';
 assert review_session_request(k,'cancel','Approved');
 assert not review_session_request(k,'cancel','Replay');
end $$;
reset role;
do $$ begin assert exists(select from public.class_sessions where status='cancelled' and id=md5('session')::uuid); end $$;
rollback;
