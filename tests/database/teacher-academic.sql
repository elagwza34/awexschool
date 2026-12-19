begin;
insert into auth.users select tid(i),i||'@fixture.test',now() from generate_series(1,5)i;
insert into profiles select tid(i),'Actor '||i,'active' from generate_series(1,5)i;
insert into account_roles select tid(i),case when i<=3 then 'teacher' else 'student' end from generate_series(1,5)i;
insert into public.grades(id) values('fixture');
insert into subjects values('fixture');
insert into teacher_profiles(user_id,subject_id) select tid(i),'fixture' from generate_series(1,3)i;
insert into courses(id,title,status,teacher_id) values(tid(10),'Course','published',tid(1));
insert into learning_groups(id,name,course_id,teacher_id,active) values(tid(11),'Group B',tid(10),tid(2),true),(tid(12),'Other',tid(10),null,true);
insert into group_members(group_id,student_id) values(tid(11),tid(4)),(tid(12),tid(5));
insert into course_enrollments(course_id,student_id,requester_id,status) values(tid(10),tid(4),tid(4),'active'),(tid(10),tid(5),tid(5),'active');
insert into remedial_classes(id,name,description,objectives,grade_id,subject_id,teacher_id,starts_on,ends_on,capacity,status)
 values(tid(15),'Practice','','','fixture','fixture',tid(3),current_date,current_date+7,10,'active');
insert into remedial_memberships(class_id,student_id) values(tid(15),tid(4));
do $$ begin
 assert not academic.manage(tid(10),null,tid(1));
 assert not academic.manage(tid(10),tid(11),tid(1));
 assert academic.manage(tid(10),tid(11),tid(2));
 assert not academic.manage(tid(10),tid(12),tid(2));
 assert not liveschool_internal.messaging_academic(tid(4),tid(1),tid(10));
 assert liveschool_internal.messaging_academic(tid(4),tid(2),tid(10));
 assert not liveschool_internal.messaging_academic(tid(5),tid(2),tid(10));
end $$;
insert into course_assignments(id,course_id,group_id,author_id) values(tid(20),tid(10),tid(11),tid(2));
insert into course_assignment_submissions(assignment_id,student_id,response) values(tid(20),tid(4),'Practice');
do $$ begin
 assert (select count(*) from in_app_notifications where source_id=tid(20) and recipient_id in(tid(5),tid(1)))=0;
 assert exists(select from in_app_notifications where source_id=tid(20) and recipient_id=tid(2));
 assert exists(select from in_app_notifications where source_id=tid(20) and recipient_id=tid(4));
end $$;
insert into class_sessions(id,teacher_id,title,group_id,starts_at,ends_at,status)
 values(tid(30),tid(2),'Math',tid(11),now()-interval '2 hours',now()-interval '1 hour','completed');
insert into session_roster_entries(session_id,student_id,display_name) values(tid(30),tid(4),'Learner');
insert into session_attendance_events(session_id,student_id,previous_status,new_status,marked_by,marked_at)
 values(tid(30),tid(4),'absent','late',tid(2),now());
insert into session_attendance(session_id,student_id,status) values(tid(30),tid(4),'late');
insert into finance.agreements(id,teacher,course,group_id,mode,fixed_minor,starts_at,created_by,requires_acceptance)
 values(tid(41),tid(2),tid(10),tid(11),'fixed',7500,now()-interval '5 days',tid(99),false);
insert into finance.earnings(agreement,teacher,session_id,amount_minor,requested_by)
 values(tid(41),tid(2),tid(30),7500,tid(99));
insert into auth.users values(tid(99),'admin@fixture.test',now());
insert into profiles(user_id,display_name,status) values(tid(99),'Reviewer','active');
insert into account_roles values(tid(99),'admin');
\ir teacher-workspace.sql
\ir teacher-reviews.sql
\ir message-intervals.sql
set local role authenticated;
do $$ declare change uuid; begin
 perform set_config('request.jwt.claim.sub',tid(2)::text,true);
 change:=submit_teacher_profile('Biography for teacher review','Degree','01012345678');
 assert change is not null;
 assert (select count(*) from teacher_profile_changes)=1;
 assert not review_teacher_profile(change,true,null);
 perform set_config('request.jwt.claim.sub',tid(1)::text,true);
 assert (select count(*) from teacher_profile_changes)=0;
 assert not review_teacher_profile(change,true,null);
 perform set_config('request.jwt.claim.sub',tid(99)::text,true);
 assert (select count(*) from teacher_profile_changes)=1;
 assert review_teacher_profile(change,true,null);
 assert not review_teacher_profile(change,false,'stale');
end $$;
reset role;
do $$ begin
 assert (select qualification from teacher_profiles where user_id=tid(2))='Degree';
end $$;
set local role authenticated;
do $$ begin
 perform set_config('request.jwt.claim.sub',tid(1)::text,true);
 assert teacher_service_report(tid(11),null,current_date,current_date+1) is null;
 assert teacher_work_summary()->>'students'='0';
 assert public.reporting_activity(current_date,current_date+1) is not null;
 assert teacher_work_summary()->>'grading'='0';
 perform set_config('request.jwt.claim.sub',tid(2)::text,true);
 assert teacher_work_summary()->>'students'='1';
 assert teacher_service_report(tid(11),null,current_date,current_date+1)->0->>'id'=tid(4)::text;
 assert teacher_service_report(tid(12),null,current_date,current_date+1) is null;
 assert teacher_service_report(null,tid(15),current_date,current_date+1) is null;
 assert teacher_work_summary()->>'grading'='1';
 assert teacher_earning_entries()->0->>'amount'='7500';
 assert (select count(*) from teacher_attendance_history(tid(30)))=1;
 assert teacher_service_report(tid(11),null,current_date-1,current_date+2)->0->>'late'='1';
 perform set_config('request.jwt.claim.sub',tid(3)::text,true);
 assert teacher_service_report(null,tid(15),current_date,current_date+1)->0->>'id'=tid(4)::text;
 assert teacher_service_report(tid(11),null,current_date,current_date+1) is null;
 assert teacher_earning_entries()='[]'::jsonb;
 assert (select count(*) from teacher_attendance_history(tid(30)))=0;
 assert teacher_work_summary()->>'classes'='1';
 assert teacher_work_summary()->>'groups'='0';
 assert teacher_work_summary()->>'students'='1';
 perform set_config('request.jwt.claim.sub',tid(4)::text,true);
 assert teacher_work_summary() is null;
end $$;
do $test$
declare v uuid; e uuid; a uuid; submitted timestamptz;
begin
 perform set_config('request.jwt.claim.sub',tid(2)::text,true);
 v:=public.exam_save_draft(null,tid(10),tid(11),
  jsonb_build_object('title','Exam fixture','opens_at',now()-interval '1 hour','closes_at',now()+interval '30 minutes','duration_seconds',600,'pass_percent',60),
  '[{"kind":"single","prompt":"Choose","options":["A","B"],"answer_key":[1],"points":2},
    {"kind":"multiple","prompt":"Choose two","options":["A","B","C"],"answer_key":[0,1],"points":2,"scoring":"partial"},
    {"kind":"essay","prompt":"Explain","points":2}]');
 perform public.exam_transition(v,'published');
 select exam into strict e from public.exam_staff_versions() where version=v;
 perform set_config('request.jwt.claim.sub',tid(4)::text,true);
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
 perform set_config('request.jwt.claim.sub',tid(1)::text,true);
 if public.exam_attempt_view(a) is not null or exists(select 1 from public.exam_grade_view(a))
   or public.exam_staff_preview(v) is not null then raise exception 'unrelated access'; end if;
 perform set_config('request.jwt.claim.sub',tid(2)::text,true);
 begin
   perform public.exam_release(a);
   raise exception 'ungraded result released';
 exception when invalid_parameter_value then null;
 end;
 perform public.exam_grade_question(a,3,1.5,'Draft feedback',null);
 if public.exam_release(a)<>1 or public.exam_release(a)<>1 then raise exception 'release was not idempotent'; end if;
 perform public.exam_grade_question(a,3,2,'Correction','Rubric recheck');
 if public.exam_release(a)<>2 then raise exception 'correction missing'; end if;
 perform set_config('request.jwt.claim.sub',tid(3)::text,true);
 begin
   perform public.exam_grade_question(a,3,0,'Unrelated','Denied');
   raise exception 'unrelated grading accepted';
 exception when insufficient_privilege then null; end;
end $test$;
reset role;
update learning_groups set teacher_id=tid(3) where id=tid(11);
set local role authenticated;
do $$ begin
 perform set_config('request.jwt.claim.sub',tid(3)::text,true);
 assert not exists(select from exam_staff_versions());
 perform set_config('request.jwt.claim.sub',tid(2)::text,true);
 assert not exists(select from exam_staff_versions());
end $$;
reset role;
do $$ begin
 assert (select count(*) from academic.releases)=2;
 assert (select count(*) from academic.audit where action='grade_correction')=1;
end $$;
rollback;
