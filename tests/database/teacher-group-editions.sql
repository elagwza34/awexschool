begin;
insert into auth.users select md5(r)::uuid,r||'@fixture.test',now() from unnest(array['teacher','admin','other','student']) r;
insert into public.profiles select id,'Fixture','active' from auth.users where email like '%@fixture.test' on conflict do nothing;
insert into public.account_roles select id,case when id=md5('other')::uuid then 'teacher' else split_part(email,'@',1) end from auth.users where email like '%@fixture.test' on conflict do nothing;
insert into public.teacher_profiles(user_id,subject_id) values(md5('teacher')::uuid,'math'),(md5('other')::uuid,'math');
insert into public.grades(id) values('g');
update teacher_profiles set onboarding_details='{"grades":["g"]}' where user_id=md5('teacher')::uuid;
insert into grades(id) values('outside');
set local role authenticated;
do $$ begin
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 assert (select array_agg(x) from teacher_edition_grades() x)=array['g'];
 begin perform save_course_edition(gen_random_uuid(),null,'outside','arabic','Math','text','[]',false);
   assert false; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$
declare c uuid; e uuid:=gen_random_uuid(); saved uuid; student uuid:=md5('student')::uuid;
begin
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 c:=save_course_edition(e,null,'g','arabic','Math','text','[]',false);
 assert exists(select from public.course_editions where id=e and course_id=c and state='draft' and units='[]');
 -- A create retry acknowledges the same course, without applying the submitted content.
 assert save_course_edition(e,null,'g','arabic','Math','text',
   '[{"title":"One","lessons":[{"title":"First","body":"A"}]}]',true)=c;
 assert exists(select from public.course_editions where id=e and state='draft' and units='[]');
 perform save_course_edition(e,c,'g','arabic','Math','text',
 '[{"title":"One","lessons":[{"title":"First","body":"A"},{"title":"Second","body":"B"}]},{"title":"Two","lessons":[{"title":"Third","body":"C"}]}]',true);
 assert exists(select from public.course_editions where id=e and course_id=c and state='review'
    and units#>>'{0,lessons,1,body}'='B' and units#>>'{1,lessons,0,body}'='C');
 insert into finance.delegations(actor,course,permission) values(md5('admin')::uuid,c,'offers');
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 perform decide_course_edition(e,'approve','Approved');
 perform decide_course_edition(e,'publish');
 assert not exists(select from finance.offers where course=c);
 assert not finance.access_allowed(student,c,null);
 select id into strict saved from lessons where title='First';
 insert into lesson_completions(student_id,lesson_id) values(student,saved);
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 e:=gen_random_uuid();
 perform save_course_edition(e,c,'g','arabic','Math II','text',
 '[{"origin":2,"title":"Two","lessons":[{"origin":1,"title":"Third","body":"C"}]},
 {"origin":1,"title":"One","lessons":[{"origin":2,"title":"Second","body":"B"},{"origin":1,"title":"First","body":"A2"}]}]',true);
 assert (select body from lessons where id=saved)='A';
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 perform decide_course_edition(e,'approve','Approved');
 perform decide_course_edition(e,'publish');
 assert exists(select from lessons l join course_units u on u.id=l.unit_id join lesson_completions lc on lc.lesson_id=l.id
  where l.id=saved and l.body='A2' and l.position=2 and u.position=2 and lc.student_id=student);
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 e:=gen_random_uuid();
 perform save_course_edition(e,c,'g','arabic','Revised','text',
   (select units from course_editions where course_id=c order by revision desc limit 1),true);
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 perform decide_course_edition(e,'reject','Needs examples');
 assert exists(select from public.course_editions where id=e and state='rejected' and reason='Needs examples');
 assert exists(select from public.in_app_notifications where event_type='course_decision' and source_id=e and recipient_id=md5('teacher')::uuid);
 assert exists(select from public.courses where id=c and status='published' and title='Math II');
end $$;
rollback;
