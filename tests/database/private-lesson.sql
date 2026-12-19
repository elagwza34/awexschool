begin;
insert into public.subjects values('math');
insert into auth.users select md5(r)::uuid,r||'@fixture.test',now() from unnest(array['teacher','admin','other','student']) r;
insert into public.profiles select id,'Fixture','active' from auth.users where email like '%@fixture.test' on conflict do nothing;
insert into public.account_roles select id,case when id=md5('other')::uuid then 'teacher' else split_part(email,'@',1) end from auth.users where email like '%@fixture.test' on conflict do nothing;
insert into public.teacher_profiles(user_id,subject_id) values(md5('teacher')::uuid,'math'),(md5('other')::uuid,'math');
insert into public.grades(id) values('g');
update teacher_profiles set onboarding_details='{"grades":["g"]}' where user_id=md5('teacher')::uuid;
insert into grades(id) values('outside');
grant usage on schema storage to authenticated;
grant select on storage.objects to authenticated;
grant select on public.lessons to authenticated;
create policy "fixture read" on public.lessons for select to authenticated using(true);
insert into storage.objects(bucket_id,name) values('lesson-media',md5('teacher')::uuid::text||'/file.pdf');
do $$ declare e uuid:=gen_random_uuid(); c uuid; s uuid:=md5('student')::uuid; first_id uuid;
begin
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 c:=save_course_edition(e,null,'g','arabic','Math','text',
 jsonb_set('[{"title":"Numbers","sequential":true,"lessons":[{"title":"First","body":"A"},{"title":"Next","body":"B","exercise":"Try it"}]}]','{0,lessons,1,asset}',to_jsonb(md5('teacher')::uuid::text||'/file.pdf')),true);
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 perform decide_course_edition(e,'approve','approved'); perform decide_course_edition(e,'publish');
 insert into course_enrollments(course_id,student_id,requester_id,status) values(c,s,s,'active');
 insert into finance.legacy_access(course,student) values(c,s);
 perform set_config('request.jwt.claim.sub',s::text,true);
 select id into strict first_id from lessons where title='First';
 assert liveschool_internal.lesson_unlocked(first_id);
 assert not liveschool_internal.media_visible(md5('teacher')::uuid::text||'/file.pdf');
end $$;
set local role authenticated;
do $$ begin
 assert (select count(*) from lessons)=1;
 assert not exists(select from storage.objects where bucket_id='lesson-media');
end $$;
reset role;
insert into lesson_completions(student_id,lesson_id) select auth.uid(),id from lessons where title='First';
set local role authenticated;
do $$ begin
 assert (select count(*) from lessons)=2;
 assert exists(select from storage.objects where bucket_id='lesson-media');
 perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
 assert not exists(select from storage.objects where bucket_id='lesson-media');
 assert not exists(select from lessons);
end $$;
rollback;
