begin;
\if :{?connected_qa}
\else
\ir auto-group-setup.sql
\endif
insert into auth.users values(tid(1),'unrelated@fixture.test',now());
insert into profiles values(tid(1),'Other teacher','active');
insert into account_roles values(tid(1),'teacher');
insert into academic.scopes values(md5('admin')::uuid,md5('c')::uuid,'admin');
\if :{?connected_qa}
\else
do $$ declare x uuid;
begin
 perform set_config('request.jwt.claim.sub',md5('student')::uuid::text,true);
 x:=finance_place_order(md5('bundle')::uuid,md5('student')::uuid,gen_random_uuid());
 insert into finance.claims(request_id,order_id,submitted_by,reference_code,state,confirmed_at)
 values(gen_random_uuid(),x,md5('student')::uuid,'paid','confirmed',now());
 insert into course_enrollments(course_id,student_id,requester_id,status) values(md5('c')::uuid,md5('student')::uuid,md5('student')::uuid,'active');
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 assert approve_group_order(x)=md5('group')::uuid;
end $$;
\endif
set local role authenticated;
do $$ declare v uuid; e uuid; a uuid; b uuid; items jsonb;
begin
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 select questions into strict items from exam_bank('Algebra / practice','[{"kind":"single","prompt":"Choose","options":["A","B"],"answer_key":[1],"points":2},{"kind":"essay","prompt":"Explain","points":2}]');
 begin perform grading_options(array['highest','last']);assert false;exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 assert grading_options(array['highest','last','average']) @> array['average'];
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 v:=exam_save_draft(null,md5('c')::uuid,md5('group')::uuid,jsonb_build_object('grading_policy','average','attempt_limit',2,'title','Group exam','opens_at',now()-interval '1 hour','closes_at',clock_timestamp()+interval '8 seconds','duration_seconds',600,'pass_percent',60),items);
 select exam into strict e from exam_staff_versions() where version=v;
 begin perform exam_transition(v,'published'); assert false; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',tid(1)::text,true);
 assert not exists(select from exam_bank());
 assert exam_staff_preview(v) is null;
 begin perform exam_save_draft(e,md5('c')::uuid,md5('group')::uuid,'{}',items); assert false; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
 begin perform exam_transition(v,'published'); assert false; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 perform exam_transition(v,'published');
 perform set_config('request.jwt.claim.sub',md5('student')::uuid::text,true);
 a:=exam_begin(e);
 perform exam_save_answer(a,1,1,'[1]');
 perform exam_save_answer(a,2,1,'"Explanation"');
 perform exam_submit(a);
 b:=exam_begin(e);
 assert b<>a;
 perform exam_save_answer(b,1,1,'[0]');
 perform exam_save_answer(b,2,1,'"Second response"');
 perform exam_submit(b);
 perform set_config('request.jwt.claim.sub',tid(1)::text,true);
 assert not exists(select from exam_grade_view(a));
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 perform exam_grade_question(a,2,1,'Reviewed',null);
 perform exam_grade_question(b,2,1,'Reviewed',null);
 begin perform exam_release(a); assert false; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 begin perform exam_release(a);assert false;exception when raise_exception then assert sqlerrm='exam_window_open';end;
 perform exam_transition(v,'closed');
 assert exam_release(a)=1;
 assert exam_release(a)=1;
 perform set_config('request.jwt.claim.sub',md5('student')::uuid::text,true);
 assert exists(select from exam_results());
 assert published_exam_scores()='[]'::jsonb;
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 assert exam_release(b)=1;
 perform set_config('request.jwt.claim.sub',md5('student')::uuid::text,true);
 assert (published_exam_scores()#>>'{0,score}')::numeric=2;
 perform set_config('request.jwt.claim.sub',tid(1)::text,true);
 assert published_exam_scores()='[]'::jsonb;
end $$;
\if :{?connected_qa}
reset role;
savepoint exam_family_review;
select pg_sleep_until(closes_at) from academic.versions where title='Group exam' and state='closed';
do $$ declare u uuid:=md5('student')::uuid; p uuid:=md5('parent')::uuid; x uuid; ver uuid;
begin
 select exam,id into strict x,ver from academic.versions where title='Group exam' and state='closed';
 perform set_config('request.jwt.claim.sub',p::text,true);
 set local role authenticated;
 assert (select count(*)=2 from selected_exam_results(u) where exam=x);
 assert not exists(select from selected_exam_results(u) r,jsonb_array_elements(r.details) d where d?'answer');
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 perform exam_transition(ver,'archived');
 perform exam_release_answers(x,'Approved review');
 perform exam_release_answers(x,'Duplicate');
 reset role;
 assert (select count(*)=1 from academic.audit where action='answer_review_release' and subject=x);
 perform set_config('request.jwt.claim.sub',p::text,true);
 set local role authenticated;
 assert exists(select from selected_exam_results(u) r,jsonb_array_elements(r.details) d where r.exam=x and d->>'answer'='B');
 reset role;
 update guardian_links set guardian_access=array['finance'] where student_id=u and guardian_id=p;
 assert not exists(select from selected_exam_results(u));
end $$;
rollback to exam_family_review;
commit;
\else
rollback;
\endif

select 'PASS exam policy authorization and release embargo';
