begin;
\ir auto-group-setup.sql
do $$ declare t uuid:=md5('teacher')::uuid; a uuid:=md5('admin')::uuid; u uuid:=md5('student')::uuid;
 c uuid:=md5('class')::uuid; b uuid; v record; k uuid; marker timestamptz;
begin
 insert into public.remedial_permissions values(a,'edit');
 insert into public.remedial_memberships(class_id,student_id) values(c,u);
 perform set_config('request.jwt.claim.sub',t::text,true);
 select id into b from exam_bank('Pair','[{"kind":"single","prompt":"Choose","options":["A","B"],"answer_key":[1],"points":2},{"kind":"essay","prompt":"Explain","points":2}]');
 assert prepare_remedial_pair(c,b,20,60,now()+interval '10 days');
 assert not prepare_remedial_pair(c,b,20,60,now()+interval '10 days');
 assert remedial_evaluations('teacher')->0->>'difference' is null;
 perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
 assert remedial_evaluations('family',u)='[]';
 perform set_config('request.jwt.claim.sub',a::text,true);
 for v in select w.id from academic.exams x join academic.versions w on w.exam=x.id where x.remedial=c loop
 perform exam_transition(v.id,'published');
 end loop;
 begin perform remedial_transition(c,'completed'); raise exception 'bypass';
 exception when raise_exception then assert sqlerrm='required_assessment_results'; end;
 assert not academic.eligible((select id from academic.exams where remedial=c and phase='final'),u);
 for v in select * from academic.exams where remedial=c order by phase desc loop
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert academic.eligible(v.id,u);
 k:=exam_begin(v.id);
 perform exam_save_answer(k,1,1,'[1]');
 perform exam_save_answer(k,2,1,'"Reason"');
 perform exam_submit(k);
 perform set_config('request.jwt.claim.sub',t::text,true);
 perform exam_grade_question(k,2,case when v.phase='initial' then 1 else 2 end,'Reviewed',null);
 begin perform exam_release(k); raise exception 'self release'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert exam_release(k)=1;
 if v.phase='initial' then
 marker:=clock_timestamp();
 perform pg_sleep(0.02);
 insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,remedial_class_id)
 values(gen_random_uuid(),t,'Practice',marker,clock_timestamp(),'completed',c);
 end if;
 end loop;
 perform remedial_transition(c,'completed');
 perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
 assert (remedial_evaluations('family',u)->0->>'difference')::numeric=25;
 delete from guardian_links where student_id=u;
 assert remedial_evaluations('family',u)='[]';
 assert (select count(*) from academic.releases where attempt=k)=1;
end $$;
rollback;
select 'PASS remedial pair, exam lifecycle, release and family comparison';
