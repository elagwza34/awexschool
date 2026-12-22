-- PA-03-01/02/03. Real persisted paid subjects plus a historical sibling's enrollment.
begin;
do $qa$
declare
 p uuid:=md5('parent')::uuid; u uuid:=md5('student')::uuid; peer uuid:=md5('other')::uuid;
 t uuid:=md5('teacher')::uuid; c uuid:=md5('c')::uuid; g uuid:=md5('group')::uuid;
 science uuid:=current_setting('fixture.science')::uuid;
 unit_id uuid:=gen_random_uuid(); lesson uuid:=gen_random_uuid(); plans jsonb; plan jsonb; before_count bigint;
begin
 assert current_database()='qa85_connected';
 assert not has_function_privilege('anon','public.guardian_course_plans(uuid)','execute');
 insert into public.course_units(id,course_id,title,position) values(unit_id,c,'Guardian unit',91);
 insert into public.lessons(id,unit_id,title,position,body) values(lesson,unit_id,'Safe title',1,'Private teaching body');
 insert into public.lesson_completions(student_id,lesson_id,completed_at) values(u,lesson,now());
 insert into public.guardian_links(guardian_id,student_id) values(p,peer);
 insert into finance.legacy_access(student,course,group_id) values(peer,c,null),(peer,c,g);
 insert into public.course_enrollments(requester_id,student_id,course_id,status) values(peer,peer,c,'active');
 update public.learning_groups set capacity=capacity+1 where id=g;
 insert into public.group_members(group_id,student_id) values(g,peer);
 select count(*) into before_count from public.lesson_completions;
 perform set_config('request.jwt.claim.sub',p::text,true);
 assert not liveschool_internal.can_read_course_lessons(c);

 assert not liveschool_internal.lesson_unlocked(lesson);
 set local role authenticated;
 assert public.lesson_materials(c)='{}'::jsonb;
 plans:=public.guardian_course_plans(u);
 assert jsonb_array_length(plans)>=2,plans::text;
 assert exists(select from jsonb_array_elements(plans) x where x->>'course'=science::text and x->>'active'='true');
 select x into strict plan from jsonb_array_elements(plans) x where x->>'course'=c::text;
 assert plan->>'active'='true' and jsonb_array_length(plan->'groups')>0;
 assert plan::text like '%Safe title%' and plan::text not like '%Private teaching body%';
 assert plan::text not like '%'||peer::text||'%' and plan::text not like '%'||t::text||'%';
 assert not exists(select from jsonb_array_elements(plan->'groups') grp where grp-'name'-'active'<>'{}');
 assert (plan->'units'->-1->'lessons'->0->>'completed') is not null;
 assert guardian_course_plans(peer)->0->'units'->-1->'lessons'->0->>'completed' is null;
 reset role;
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert liveschool_internal.can_read_course_lessons(c);
 assert guardian_course_plans(u) is null;
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert liveschool_internal.can_read_course_lessons(c);
 assert guardian_course_plans(u) is null;
 reset role;
 assert (select count(*) from public.lesson_completions)=before_count;
 perform set_config('request.jwt.claim.sub',p::text,true);
 update finance.entitlements set suspended_at=now() where student=u and course=c;
 delete from finance.legacy_access where student=u and course=c;
 assert exists(select from jsonb_array_elements(guardian_course_plans(u)) x where x->>'course'=c::text and x->>'active'='false' and x::text like '%Safe title%');
 update public.guardian_links set guardian_access=array['finance'] where guardian_id=p and student_id=u;
 assert guardian_course_plans(u) is null;
 assert guardian_course_plans(peer) is not null;
 delete from public.guardian_links where guardian_id=p and student_id=peer;
 assert guardian_course_plans(peer) is null;
end $qa$;
rollback;
select 'PASS PA-03 scoped titles, group metadata, prior learning and lesson denial';
