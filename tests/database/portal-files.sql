begin;
\if :{?connected_qa}
\else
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

insert into public.group_members(group_id,student_id) values(md5('group')::uuid,md5('student')::uuid);
insert into course_enrollments(course_id,student_id,requester_id,status) values(md5('c')::uuid,md5('student')::uuid,md5('student')::uuid,'active');
insert into finance.legacy_access(course,student,group_id) values(md5('c')::uuid,md5('student')::uuid,md5('group')::uuid);
\endif
grant usage on schema storage to authenticated;
grant select on storage.objects to authenticated;
insert into storage.objects(bucket_id,name) select 'portal-private',md5('teacher')::uuid::text||'/'||md5(k)::uuid::text||'.pdf' from unnest(array['a','b']) k;
select set_config('test.thread',(select id::text from chat_threads where group_id=md5('group')::uuid),true);
set local role authenticated;
do $$ declare t uuid:=md5('teacher')::uuid; a text:=t::text||'/'||md5('a')::uuid::text||'.pdf'; b text:=t::text||'/'||md5('b')::uuid::text||'.pdf'; h uuid:=current_setting('test.thread')::uuid;
begin
 assert h is not null;
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert submit_portal_file(null,md5('a')::uuid,null,a);
 assert not verify_qualification(a,true,'self');
 assert submit_portal_file(h,md5('b')::uuid,'Read',b);
 assert submit_portal_file(h,md5('b')::uuid,'Read',b);
 perform set_config('request.jwt.claim.sub',md5('student')::uuid::text,true);
 assert (select count(*) from thread_files(h,null,null) where asset=b)=1;
 assert exists(select from storage.objects where name=b);
 assert not exists(select from storage.objects where name=a);
 perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
 assert not exists(select from storage.objects where name=b);
 assert not exists(select from thread_files(h,null,null));
 assert not exists(select from messaging_thread_history(h,null,null));
 assert not can_submit_file(h);
 begin perform send_message(h,gen_random_uuid(),'No membership');assert false;
 exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
 assert not exists(select from storage.objects where bucket_id='portal-private');
 assert not exists(select from thread_files(h,null,null));
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 assert exists(select from storage.objects where name=a);
 assert not exists(select from storage.objects where name=b);
 assert verify_qualification(a,true,'checked');
 assert not verify_qualification(a,false,'replay');
end $$;
\if :{?connected_qa}
reset role;
commit;
\else
rollback;
\endif
