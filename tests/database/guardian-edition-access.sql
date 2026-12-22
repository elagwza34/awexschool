-- PA-03-02. Exercise the actual publisher twice, then query the currently published outline.
begin;
grant usage on schema storage to authenticated;
grant select on storage.objects to authenticated;
do $qa$
declare
 t uuid:=md5('teacher')::uuid; p uuid:=md5('parent')::uuid; u uuid:=md5('student')::uuid;
 a uuid:=md5('admin')::uuid; e uuid; c uuid; lid uuid; material text:=t::text||'/'||gen_random_uuid()::text||'.pdf';
 content jsonb; plan jsonb; stamp timestamptz;
begin
 assert current_database()='qa85_connected';
 insert into storage.objects(bucket_id,name) values('lesson-media',material);
 content:=jsonb_set('[{"title":"Lesson plan","lessons":[{"title":"Public title","body":"Body only for the learner","exercise":"Private question"}]}]'::jsonb,
   '{0,lessons,0,asset}',to_jsonb(material));
 for revision in 1..2 loop
   perform set_config('request.jwt.claim.sub',t::text,true);
   e:=gen_random_uuid();
   c:=save_course_edition(e,c,'p2','arabic','Parent plan '||revision,'Description',content,true);
   perform set_config('request.jwt.claim.sub',a::text,true);
   perform decide_course_edition(e,'approve','Content reviewed');
   perform decide_course_edition(e,'publish');
   if revision=1 then
     insert into public.course_enrollments(course_id,student_id,requester_id,status) values(c,u,u,'active');
     insert into finance.legacy_access(course,student) values(c,u);
     select l.id into strict lid from public.lessons l join public.course_units b on l.unit_id=b.id where b.course_id=c;
     insert into public.lesson_completions(student_id,lesson_id,completed_at) values(u,lid,now()) returning completed_at into stamp;
   end if;
   perform set_config('request.jwt.claim.sub',u::text,true);
   set local role authenticated;
   assert lesson_materials(c)->lid::text->>'asset'=material;
   assert exists(select from storage.objects where bucket_id='lesson-media' and name=material);
   perform set_config('request.jwt.claim.sub',p::text,true);
   assert not exists(select from storage.objects where name=material);
   assert public.lesson_materials(c)='{}'::jsonb;
   select x into strict plan from jsonb_array_elements(guardian_course_plans(u)) x where x->>'course'=c::text;
   assert plan->>'title'='Parent plan '||revision;
   assert plan->'units'->0->'lessons'->0 @> '{"attachment":true,"exercise":true,"title":"Public title"}';
   assert position(material in plan::text)=0 and plan::text not like '%Body only%' and plan::text not like '%Private question%';
   assert (plan#>>'{units,0,lessons,0,completed}')::timestamptz=stamp;
   reset role;
   assert exists(select from public.lesson_completions where student_id=u and lesson_id=lid and completed_at=stamp), format('revision %s user %s row %s stamp %s',revision,current_user,(select max(completed_at) from public.lesson_completions where lesson_id=lid),stamp);
   assert not exists(select from public.lesson_completions where student_id=p and lesson_id=lid);
   select jsonb_set(units,'{0,lessons,0,body}','"Body only for revised edition"') into content from public.course_editions where id=e;
 end loop;
end $qa$;
rollback;
select 'PASS PA-03-02 two approved editions, retained progress and protected media denial';
