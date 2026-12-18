begin;
insert into auth.users select md5(r)::uuid,r||'@fixture.test',now() from unnest(array['teacher','admin','other','student']) r;
insert into public.profiles select id,'Fixture','active' from auth.users;
insert into public.account_roles select id,case when id=md5('other')::uuid then 'teacher' else split_part(email,'@',1) end from auth.users;
insert into public.teacher_profiles(user_id,subject_id) values(md5('teacher')::uuid,'math'),(md5('other')::uuid,'math');
insert into public.grades(id) values('g');
set local role authenticated;
do $$
declare e uuid:=gen_random_uuid(); c uuid; content jsonb:='[{"title":"numbers","lessons":[{"title":"addition","body":"one"}]}]';
begin
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 c:=public.save_course_edition(e,null,'g','arabic','Math','text',content,false);
 assert public.save_course_edition(e,null,'g','arabic','Math','text',content,false)=c;
 perform public.save_course_edition(e,c,'g','arabic','Math','text',content,true);
 perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
 assert not exists(select from public.course_editions);
 begin perform public.save_course_edition(e,c,'g','arabic','Math','text',content,true); raise exception 'foreign edit'; exception when insufficient_privilege then null; end;
 begin perform public.decide_course_edition(e,'approve','ok'); raise exception 'foreign approval'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 begin perform public.decide_course_edition(e,'reject',' '); assert false; exception when raise_exception then assert sqlerrm='reason required'; end;
 perform public.decide_course_edition(e,'reject','revise');
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 e:=gen_random_uuid();
 perform public.save_course_edition(e,c,'g','arabic','Math','text',content,true);
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 perform public.decide_course_edition(e,'approve','checked');
 begin perform public.decide_course_edition(e,'publish',null,0,30); raise exception 'ungranted offer'; exception when insufficient_privilege then null; end;
end $$;
reset role;
insert into finance.delegations(actor,course,permission) select md5('admin')::uuid,id,'offers' from public.courses;
do $$
declare c uuid; e uuid; content jsonb; student uuid:=md5('student')::uuid; g uuid:=gen_random_uuid();
begin
 select course_id,id,units into strict c,e,content from public.course_editions where state='approved';
 perform public.decide_course_edition(e,'publish',null,0,30);
 insert into public.lesson_completions(student_id,lesson_id) select student,id from public.lessons;
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 e:=gen_random_uuid();
 perform public.save_course_edition(e,c,'g','arabic','Math II','text',jsonb_set(content,'{0,lessons,0,body}','"two"'),true);
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 perform public.decide_course_edition(e,'approve','checked');
 perform public.decide_course_edition(e,'publish',null,100,30);
 assert exists(select from public.lesson_completions join public.lessons on lesson_id=id where body='two');
 assert (select count(*) from finance.offers where retired_at is null)=1;
 assert (select count(*) from public.course_editions where state='published')=2;
 insert into public.learning_groups(id,course_id,active) values(g,c,true);
 insert into finance.legacy_access(course,student,group_id) values(c,student,g);
 assert finance.access_allowed(student,c,g) and not finance.access_allowed(student,c,null);
 delete from finance.legacy_access;
 insert into finance.legacy_access(course,student) values(c,student);
 assert finance.access_allowed(student,c,null) and not finance.access_allowed(student,c,g);
 delete from finance.legacy_access;
 insert into finance.orders(id,request_id,payer,student,offer,course,group_id,currency,price_minor,discount_minor,terms)
 select e,gen_random_uuid(),student,student,id,c,g,'EGP',price_minor,0,'{}' from finance.offers where retired_at is null;
 insert into finance.entitlements(order_id,student,course,group_id,starts_at,ends_at,grace_ends_at)
 values(e,student,c,g,now()-interval '1 day',now()+interval '1 day',now()+interval '1 day');
 assert finance.access_allowed(student,c,g) and not finance.access_allowed(student,c,null);
 update finance.entitlements set suspended_at=now() where order_id=e;
 assert not finance.access_allowed(student,c,g);
 update finance.entitlements set group_id=null,suspended_at=null where order_id=e;
 assert finance.access_allowed(student,c,null) and not finance.access_allowed(student,c,g);
 update finance.entitlements set revoked_at=now() where order_id=e;
 assert not finance.access_allowed(student,c,null);
 begin
   insert into public.courses(id,title,status) values(gen_random_uuid(),'Unapproved','published');
   assert false;
 exception when raise_exception then assert sqlerrm='edition publication required'; end;
 perform public.assign_course_draft(md5('teacher')::uuid,'g','math','arabic','New draft','');
 assert exists(select from public.course_editions where state='draft' and title='New draft');
 update public.profiles set status='suspended' where user_id=md5('admin')::uuid;
 begin perform public.decide_course_edition(e,'approve','ok'); raise exception 'suspended'; exception when insufficient_privilege then null; end;
end $$;
rollback;
