\set ON_ERROR_STOP on
\ir ../../supabase/migrations/20261222030000_save_private_exam_bank.sql
begin;
insert into auth.users values
('00000000-0000-0000-0000-000000000011','teacher@fixture.test',now()),
('00000000-0000-0000-0000-000000000012','student@fixture.test',now()),
('00000000-0000-0000-0000-000000000013','parent@fixture.test',now()),
('00000000-0000-0000-0000-000000000014','other@fixture.test',now());
insert into public.profiles values
('00000000-0000-0000-0000-000000000011','Teacher','active'),
('00000000-0000-0000-0000-000000000012','Student','active'),
('00000000-0000-0000-0000-000000000013','Parent','active'),
('00000000-0000-0000-0000-000000000014','Other student','active');
insert into public.account_roles values
('00000000-0000-0000-0000-000000000011','teacher'),
('00000000-0000-0000-0000-000000000012','student'),
('00000000-0000-0000-0000-000000000013','parent'),
('00000000-0000-0000-0000-000000000014','student');
insert into public.courses values ('00000000-0000-0000-0000-000000000021','Exam course','test','published','00000000-0000-0000-0000-000000000011');
insert into public.course_enrollments values ('00000000-0000-0000-0000-000000000021','00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000012','active');
insert into public.guardian_links values ('00000000-0000-0000-0000-000000000013','00000000-0000-0000-0000-000000000012');
create temporary table test_ids(kind text primary key,id uuid);
grant select,insert on test_ids to authenticated;
set local role authenticated;
do $bank$
declare item jsonb:='[{"kind":"single","points":1,"prompt":"One?","options":["1","2"],"answer_key":[0]}]';
  saved uuid;
begin
  assert not has_function_privilege('anon','public.save_private_exam_bank(text,jsonb)','execute');
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000011',true);
  saved:=public.save_private_exam_bank('Arithmetic',item);
  assert saved is not null and public.save_private_exam_bank(' Arithmetic ',item)=saved;
  assert (select count(*)=1 from public.exam_bank() b where b.questions=item and b.title='Arithmetic');
  assert public.save_private_exam_bank('Arithmetic',jsonb_set(item,'{0,points}','2'))<>saved;
  begin perform public.save_private_exam_bank('Arithmetic','[]'); assert false;
  exception when invalid_parameter_value then null;end;
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000012',true);
  begin perform public.save_private_exam_bank('Arithmetic',item);assert false;
  exception when insufficient_privilege then null;end;
end $bank$;
do $test$
declare v uuid; e uuid; a uuid; submitted timestamptz;
begin
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000011',true);
 v:=public.exam_save_draft(null,'00000000-0000-0000-0000-000000000021',null,
  jsonb_build_object('title','Exam fixture','opens_at',now()-interval '1 hour','closes_at',now()+interval '30 minutes','duration_seconds',600,'pass_percent',60),
  '[{"kind":"single","prompt":"Choose","options":["A","B"],"answer_key":[1],"points":2},
    {"kind":"multiple","prompt":"Choose two","options":["A","B","C"],"answer_key":[0,1],"points":2,"scoring":"partial"},
    {"kind":"essay","prompt":"Explain","points":2}]');
 perform public.exam_transition(v,'published');
 select exam into strict e from public.exam_staff_versions() where version=v;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000012',true);
 a:=public.exam_begin(e);
 if a<>public.exam_begin(e) then raise exception 'resume mismatch'; end if;
 if public.exam_attempt_view(a)::text like '%answer_key%' then raise exception 'key leak'; end if;
 if not public.exam_save_answer(a,1,2,'[1]') or public.exam_save_answer(a,1,1,'[0]') then raise exception 'bad sequence'; end if;
 perform public.exam_save_answer(a,2,1,'[0]');
 perform public.exam_save_answer(a,3,1,'"Fixture essay"');
 submitted:=public.exam_submit(a);
 if submitted is distinct from public.exam_submit(a) then raise exception 'submit changed'; end if;
 if public.exam_save_answer(a,1,3,'[0]') then raise exception 'late update'; end if;
 if exists(select 1 from public.exam_results()) then raise exception 'unreleased result exposed'; end if;
 begin
   perform public.exam_begin(e);
   raise exception 'attempt limit missing';
 exception when invalid_parameter_value then null;
 end;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000014',true);
 if public.exam_attempt_view(a) is not null or exists(select 1 from public.exam_grade_view(a))
   or public.exam_staff_preview(v) is not null then raise exception 'unrelated access'; end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000011',true);
 begin
   perform public.exam_release(a);
   raise exception 'ungraded result released';
 exception when invalid_parameter_value then null;
 end;
 perform public.exam_grade_question(a,3,1.5,'Draft feedback',null);
 if public.exam_release(a)<>1 or public.exam_release(a)<>1 then raise exception 'release was not idempotent'; end if;
 perform public.exam_grade_question(a,3,2,'Correction','Rubric recheck');
 if public.exam_release(a)<>2 then raise exception 'correction missing'; end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000013',true);
 if not exists(select 1 from public.exam_results() where attempt=a and score=5 and maximum=6 and passed)
   or exists(select 1 from public.exam_results() where details::text like '%Correction%') then
   raise exception 'wrong released score or premature feedback';
 end if;
 assert exists(select from public.selected_exam_results('00000000-0000-0000-0000-000000000012') where attempt=a);
 assert not exists(select from public.selected_exam_results('00000000-0000-0000-0000-000000000014'));
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000014',true);
 assert not exists(select from public.selected_exam_results('00000000-0000-0000-0000-000000000012'));
 insert into test_ids values('version',v);
end
$test$;
reset role;
do $test$
begin
  begin
    update academic.questions set prompt='Changed' where version=(select id from test_ids where kind='version');
    raise exception 'published content changed';
  exception when raise_exception then
    if sqlerrm<>'exam_version_frozen' then raise; end if;
  end;
  if (select count(*) from academic.releases)<>2 or (select count(*) from academic.audit where action='grade_correction')<>1 then
    raise exception 'history not preserved';
  end if;
end
$test$;
rollback;
