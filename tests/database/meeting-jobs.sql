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
do $$ declare job jsonb; s uuid:=md5('session')::uuid;
begin
 assert not has_function_privilege('authenticated','public.claim_meeting_job(text)','execute');
 assert has_function_privilege('service_role','public.claim_meeting_job(text)','execute');
 job:=public.claim_meeting_job('google');
 assert (job->>'session_id')::uuid=s;
 assert public.claim_meeting_job('zoom') is null;
 assert not public.finish_meeting_job(gen_random_uuid(),'unknown',null,null);
 assert public.finish_meeting_job((job->>'lease')::uuid,'local-contract','https://meet.google.com/abc-defg-hij',null);
 assert not public.finish_meeting_job((job->>'lease')::uuid,'local-contract',null,null);
 update class_sessions set title='Changed' where id=s;
 job:=public.claim_meeting_job('teams');
 assert job->>'provider'='google' and job->>'remote_id'='local-contract';
 assert public.finish_meeting_job((job->>'lease')::uuid,'local-contract',null,null);
 update class_sessions set status='cancelled' where id=s;
 job:=public.claim_meeting_job('google');
 assert (job->>'cancelled')::boolean;
 assert public.finish_meeting_job((job->>'lease')::uuid,'local-contract',null,null);
 assert not exists(select from session_meetings where session_id=s);
end $$;
rollback;
