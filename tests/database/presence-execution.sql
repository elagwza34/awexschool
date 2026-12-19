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
update public.courses set track='arabic' where id=md5('c')::uuid;
insert into public.learning_groups(id,teacher_id,course_id,name,weekday,starts_at_local,timezone,active,capacity)
 values(md5('group')::uuid,md5('teacher')::uuid,md5('c')::uuid,'Original',1,'12:00','Africa/Cairo',true,1);

do $$ declare t uuid:=md5('teacher')::uuid; u uuid:=md5('student')::uuid; a uuid:=md5('admin')::uuid;
 g uuid:=md5('group')::uuid; s uuid:=gen_random_uuid(); x uuid:=gen_random_uuid(); b timestamptz:=now()-interval '2 hours';
begin
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert attendance_rules(1,0,1) is null;
 assert not has_function_privilege('authenticated','public.import_presence(text,text,text,uuid,timestamptz,timestamptz)','execute');
 insert into finance.agreements(id,teacher,course,group_id,mode,fixed_minor,starts_at,created_by)
 values(x,t,md5('c')::uuid,g,'fixed',5000,b-interval '2 days',a);
 insert into finance.agreement_acceptances values(x,t,b-interval '3 days');
 for i in 1..2 loop
 s:=gen_random_uuid();
 insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,group_id)
 values(s,t,'Session',b,b+interval '1 hour','completed',g);
 insert into public.session_roster_snapshots(session_id,source,captured_by) values(s,'group',t) on conflict do nothing;
 insert into public.session_roster_entries(session_id,student_id,display_name,enrolled_at) values(s,u,'Learner',b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert confirm_execution(s) is null;
 assert attendance_rules(95,5,12)->>'minimum'='95';
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert confirm_execution(s)='incomplete';
 if i=1 then
 insert into liveschool_internal.session_sync(session_id,remote_id,provider,state) values(s,'m','zoom','done');
 assert import_presence('zoom','m','1',u,b-interval '1 hour',b+interval '25 minutes');
 assert not import_presence('zoom','m','1',u,b,b+interval '25 minutes');
 assert import_presence('zoom','m','2',u,b+interval '20 minutes',b+interval '45 minutes');
 assert import_presence('zoom','m','3',t,b,now());
 assert not import_presence('zoom','m','4',a,b,now());
 assert teacher_session_marks(s)->0->'connection'->>'seconds'='2700';
 assert teacher_session_marks(s)->0->'connection'->>'suggestion'='present';
 assert teacher_review_mark(s,u,'late',null,null);
 assert confirm_execution(s)='approved';
 assert confirm_execution(s)='approved';
 else
 assert teacher_review_mark(s,u,'absent',null,null);
 assert confirm_execution(s)='review';
 end if;
 end loop;
 assert (select count(*) from finance.earnings where agreement=x)=2;
 insert into public.group_members(group_id,student_id,enrolled_at) values(g,u,b);
 assert jsonb_array_length(teacher_export('excel',null,null,null,null))=2;
 assert jsonb_array_length(teacher_export('print',g,null,current_date-2,current_date+1))=1;
 assert (select count(*) from liveschool_internal.teacher_exports where actor=t)=2;
 assert (select count(*) from finance.postings p join finance.earnings e on e.id=p.source where e.agreement=x and p.amount_minor=5000)=1;
end $$;
rollback;
