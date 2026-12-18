begin;
insert into auth.users select md5(r)::uuid,r||'@fixture.test',now() from unnest(array['teacher','admin','other','student']) r;
insert into public.profiles select id,'Fixture','active' from auth.users;
insert into public.account_roles select id,case when id=md5('other')::uuid then 'teacher' else split_part(email,'@',1) end from auth.users;
insert into public.teacher_profiles(user_id,subject_id) values(md5('teacher')::uuid,'math'),(md5('other')::uuid,'math');
insert into public.grades(id) values('g');
do $$
declare c uuid; e uuid:=gen_random_uuid(); saved uuid; student uuid:=md5('student')::uuid;
begin
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 c:=save_course_edition(e,null,'g','arabic','Math','text',
 '[{"title":"One","lessons":[{"title":"First","body":"A"},{"title":"Second","body":"B"}]},{"title":"Two","lessons":[{"title":"Third","body":"C"}]}]',true);
 insert into finance.delegations(actor,course,permission) values(md5('admin')::uuid,c,'offers');
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 perform decide_course_edition(e,'approve','Approved');
 perform decide_course_edition(e,'publish',null,0,30);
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
 perform decide_course_edition(e,'publish',null,0,30);
 assert exists(select from lessons l join course_units u on u.id=l.unit_id join lesson_completions lc on lc.lesson_id=l.id
  where l.id=saved and l.body='A2' and l.position=2 and u.position=2 and lc.student_id=student);
end $$;
rollback;
