begin;
\if :{?connected_qa}
\else
\ir auto-group-setup.sql
\ir prepare-pair.sql
\endif
do $$ declare t uuid:=md5('teacher')::uuid; a uuid:=md5('admin')::uuid; u uuid:=md5('student')::uuid;
 c uuid:=md5('class')::uuid; b uuid; f uuid; v record; k uuid; marker timestamptz;
begin
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin perform remedial_transition(c,'completed'); raise exception 'bypass';
 exception when raise_exception then assert sqlerrm='required_assessment_results'; end;
 assert not academic.eligible((select id from academic.exams where remedial=c and phase='final'),u);
 for v in select * from academic.exams where remedial=c order by phase desc loop
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert academic.eligible(v.id,u),v.phase;
 k:=exam_begin(v.id);
 perform exam_save_answer(k,1,1,'[1]');
 perform exam_save_answer(k,2,1,'"Reason"');
 if current_database()='qa85_connected' then
   perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
   set local role authenticated;
   assert public.guardian_exam_in_progress(u) is true;
   assert public.guardian_exam_in_progress(md5('other')::uuid) is null;
   assert public.exam_attempt_view(k) is null;
   assert not exists(select from selected_exam_results(u) where attempt=k);
   assert not exists(select from public.exam_grade_view(k));
   begin perform public.exam_begin(v.id);assert false;exception when insufficient_privilege then null;end;
   begin perform public.exam_save_answer(k,1,2,'[0]');assert false;exception when insufficient_privilege then null;end;
   begin perform public.exam_submit(k);assert false;exception when insufficient_privilege then null;end;
   reset role;
   assert not has_table_privilege('authenticated','academic.answers','select');
   assert not has_table_privilege('authenticated','academic.questions','select');
   assert not exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='academic'
     and tablename in ('attempts','answers','questions'));
   assert exists(select from academic.answers where attempt=k and ordinal=1 and sequence=1 and response='[1]');
   assert exists(select from academic.attempts where id=k and submitted_at is null);
   update public.guardian_links set guardian_access=array['finance'] where student_id=u and guardian_id=md5('parent')::uuid;
   assert public.guardian_exam_in_progress(u) is null;
   update public.guardian_links set guardian_access=null where student_id=u and guardian_id=md5('parent')::uuid;
   perform set_config('request.jwt.claim.sub',u::text,true);
 end if;
 perform exam_submit(k);
 if current_database()='qa85_connected' then
   perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
   assert public.guardian_exam_in_progress(u) is false;
   perform set_config('request.jwt.claim.sub',u::text,true);
 end if;
 if current_database()='qa85_connected' and v.phase='initial' then
   declare compensation uuid;
   begin
     begin
       perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
       assert public.submit_guardian_exam_petition(u,k,0,0,'Connection interrupted',gen_random_uuid());
       compensation:=(public.guardian_exam_petitions(u)->'history'->0->>'id')::uuid;
       assert not exists(select from academic.accommodations where exam=v.id and student=u and extra_attempts>0);
       perform set_config('request.jwt.claim.sub',t::text,true);
       assert assess_exam_review(compensation,'endorse',null,'Confirmed');
       perform set_config('request.jwt.claim.sub',a::text,true);
       begin
         update public.guardian_links set guardian_access='{}' where guardian_id=md5('parent')::uuid and student_id=u;
         update public.guardian_links set guardian_access=null where guardian_id=md5('parent')::uuid and student_id=u;
         perform finalize_exam_review(compensation,true,null,'Stale');
         assert false;
       exception when insufficient_privilege then null;end;
       assert finalize_exam_review(compensation,true,null,'Confirmed outage');
       assert exists(select from academic.accommodations where exam=v.id and student=u and extra_attempts=1);
       assert not finalize_exam_review(compensation,true,null,'Repeated');
       raise sqlstate 'P9996';
     exception when sqlstate 'P9996' then null;end;
     assert ask_exam_review(k,0,'Interrupted connection',gen_random_uuid());
     compensation:=(exam_review_list()->0->>'id')::uuid;
     perform set_config('request.jwt.claim.sub',t::text,true);
     assert assess_exam_review(compensation,'endorse',null,'Verified interruption');
     assert not finalize_exam_review(compensation,true,null,'Teacher alone');
     perform set_config('request.jwt.claim.sub',a::text,true);
     assert finalize_exam_review(compensation,true,null,'Approved once');
     assert not finalize_exam_review(compensation,true,null,'Already approved');
     assert exists(select from academic.accommodations where exam=v.id and student=u and extra_attempts=1);
     raise exception using errcode='Q1001';
   exception when sqlstate 'Q1001' then null;
   end;
 end if;
 perform set_config('request.jwt.claim.sub',t::text,true);
 perform exam_grade_question(k,2,case when v.phase='initial' then 1 else 2 end,'Reviewed',null);
 begin perform exam_release(k); raise exception 'self release'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin perform exam_release(k);assert false;exception when raise_exception then assert sqlerrm='exam_window_open';end;
 perform pg_sleep_until((select w.closes_at from academic.versions w join academic.attempts att on att.version=w.id where att.id=k));
 if current_database()='qa85_connected' then
   perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
   assert not exists(select from selected_exam_results(u) where attempt=k);
   perform set_config('request.jwt.claim.sub',a::text,true);
 end if;
 assert exam_release(k)=1;
 if v.phase='initial' then
 marker:=clock_timestamp();
 perform pg_sleep(0.02);
 if current_database()='qa85_connected' then
   -- Advance the isolated session clock after the initial result. The third slot was never purchased.
   update public.class_sessions set status='cancelled' where remedial_class_id=c and status='scheduled'
     and not finance.session_entitled(u,c,id);
   update public.class_sessions set starts_at=marker,ends_at=clock_timestamp(),status='completed'
     where remedial_class_id=c and status='scheduled' and finance.session_entitled(u,c,id);
   assert (select count(*)=2 from public.class_sessions where remedial_class_id=c and status='completed');
 else
   insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,remedial_class_id)
   values(gen_random_uuid(),t,'Practice',marker,clock_timestamp(),'completed',c);
 end if;
 end if;
 end loop;
 perform remedial_transition(c,'completed');
 perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
 assert (remedial_evaluations('family',u)->0->>'difference')::numeric=25;
 declare m date:=date_trunc('month',now() at time zone 'Africa/Cairo')::date; snap jsonb;
 begin
   snap:=public.family_month_archive(u,m,true);
   assert jsonb_array_length(snap)=1 and jsonb_array_length(snap->0->'data'->'grades')=(
     select count(distinct att.id) from academic.attempts att join academic.releases rel on rel.attempt=att.id
     where att.student=u and date_trunc('month',rel.at at time zone 'Africa/Cairo')::date=m);
   assert jsonb_array_length(snap->0->'data'->'grades')>=2 and not (snap::text like '%"details"%');
   assert public.family_month_archive(u,m,true)=snap;
   assert public.family_month_archive(md5('other')::uuid,m,true) is null;
   assert public.family_report_settings(1) is null;
   assert not has_table_privilege('authenticated','liveschool_internal.family_report_versions','select');
   assert not has_function_privilege('authenticated','liveschool_internal.issue_family_month(uuid,date)','execute');
 end;
 if current_database()='qa85_connected' then
   assert exists(select from jsonb_array_elements(remedial_skill_report('family',u)) skills where skills->>'skill'='Reasoning' and (skills->>'difference')::numeric=50);
   declare case_id uuid;
   begin
    perform set_config('request.jwt.claim.sub',u::text,true);
    assert not ask_exam_review(k,0,'Closed window',gen_random_uuid());
    begin
     perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
     assert public.guardian_exam_petitions(u) is null;
     assert not public.submit_guardian_exam_petition(u,k,1,2,'Not mine',gen_random_uuid());
     perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
     assert public.guardian_exam_petitions(u)->'options' is not null;
     assert not public.submit_guardian_exam_petition(u,k,100,2,'Stale',gen_random_uuid());
     assert public.submit_guardian_exam_petition(u,k,1,2,'Check points',gen_random_uuid());
     case_id:=(public.guardian_exam_petitions(u)->'history'->0->>'id')::uuid;
     assert not public.escalate_guardian_exam_petition(u,case_id);
     perform set_config('request.jwt.claim.sub',u::text,true);
     assert not ask_exam_review(k,2,'Already requested',gen_random_uuid());
     perform set_config('request.jwt.claim.sub',t::text,true);
     assert assess_exam_review(case_id,'decline',null,'Check evidence');
     perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
     assert public.escalate_guardian_exam_petition(u,case_id);
     assert not public.escalate_guardian_exam_petition(u,case_id);
     perform set_config('request.jwt.claim.sub',a::text,true);
     assert finalize_exam_review(case_id,true,1,'Reviewed');
     assert (select count(*)=2 from academic.releases where attempt=k);
     assert exists(select from public.in_app_notifications where recipient_id=md5('parent')::uuid and event_key=case_id::text);
     assert not finalize_exam_review(case_id,true,1,'Replay');
     perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
     assert public.guardian_exam_petitions(u)->'history'->0->>'reply'='Reviewed';
     insert into liveschool_internal.family_report_schedule(reviewer,every_months,starts)
       values(a,1,date_trunc('month',now() at time zone 'Africa/Cairo')::date);
     perform liveschool_internal.run_family_reports();
     perform liveschool_internal.run_family_reports();
     declare revised jsonb:=public.family_month_archive(u,date_trunc('month',now() at time zone 'Africa/Cairo')::date,true);
     begin
       assert jsonb_array_length(revised)=2 and revised->0->>'previous'=revised->1->>'id';
       assert revised->0->'data'->'grades'<>revised->1->'data'->'grades';
       update public.guardian_links set guardian_access=array['finance'] where student_id=u and guardian_id=md5('parent')::uuid;
       assert family_learning_report(u) is null;
       assert guardian_exam_petitions(u) is null;
     end;
     raise sqlstate 'P9997';
    exception when sqlstate 'P9997' then null;end;
    assert ask_exam_review(k,2,'Please review the reasoning',gen_random_uuid());
    assert not ask_exam_review(k,2,'Duplicate',gen_random_uuid());
    case_id:=(exam_review_list()->0->>'id')::uuid;
    assert case_id is not null;
    assert not assess_exam_review(case_id,'endorse',1,'Self');
    perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
    assert exam_review_list()='[]';
    assert remedial_skill_report('family',u)='[]';
    perform set_config('request.jwt.claim.sub',t::text,true);
    assert assess_exam_review(case_id,'decline',null,'Check supporting data');
    perform set_config('request.jwt.claim.sub',u::text,true);
    assert assess_exam_review(case_id,'escalate',null,null);
    assert (select count(*)=1 from academic.releases where attempt=k);
    perform set_config('request.jwt.claim.sub',a::text,true);
    assert finalize_exam_review(case_id,true,1,'Approved correction');
    assert not finalize_exam_review(case_id,true,1,'Repeat');
    assert (select count(*)=2 from academic.releases where attempt=k);
    perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
    insert into liveschool_internal.family_report_schedule(reviewer,every_months,starts)
    values(a,1,date_trunc('month',now() at time zone 'Africa/Cairo')::date);
    perform liveschool_internal.run_family_reports();
    perform liveschool_internal.run_family_reports();
    assert (select count(*)=2 from liveschool_internal.family_report_versions where student=u);
    declare versions jsonb:=public.family_month_archive(u,date_trunc('month',now() at time zone 'Africa/Cairo')::date,true);
    begin
      assert jsonb_array_length(versions)=2 and versions->0->>'previous'=versions->1->>'id';
      assert versions->0->'data'->'grades'<>versions->1->'data'->'grades';
      update public.guardian_links set guardian_access=array['finance'] where student_id=u and guardian_id=md5('parent')::uuid;
      assert public.family_month_archive(u,date_trunc('month',now() at time zone 'Africa/Cairo')::date,false) is null;
      update public.guardian_links set guardian_access=null where student_id=u and guardian_id=md5('parent')::uuid;
    end;
    perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
    assert (remedial_evaluations('family',u)->0->>'difference')::numeric=0;
    assert family_learning_report(u) is not null;
    assert not exists(select from jsonb_array_elements(remedial_skill_report('family',u)) sk where (sk->>'difference')::numeric<>0);
   end;
 end if;

 assert (select count(*) from academic.releases where attempt=k)=case when current_database()='qa85_connected' then 2 else 1 end;
end $$;
-- Use a new statement timestamp after both assessment windows have closed.
do $$ declare u uuid:=md5('student')::uuid; p uuid:=md5('parent')::uuid; x uuid; ver uuid;
begin
 if current_database()='qa85_connected' then
   select e.id,v.id into strict x,ver from academic.exams e join academic.versions v on v.exam=e.id
     where e.remedial=md5('class')::uuid and e.phase='initial';
   perform set_config('request.jwt.claim.sub',p::text,true);
   set local role authenticated;
   assert exists(select from selected_exam_results(u) where exam=x);
   assert not exists(select from selected_exam_results(u) r,jsonb_array_elements(r.details) d where d?'answer');
   begin perform exam_release_answers(x,'Parent');assert false;exception when insufficient_privilege then null;end;
   reset role;
   perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
   begin perform exam_transition(ver,'closed');assert false;exception when insufficient_privilege then null;end;
   update guardian_links set guardian_access=array['finance'] where student_id=u and guardian_id=p;
   assert not exists(select from selected_exam_results(u));
 end if;
 perform set_config('request.jwt.claim.sub',p::text,true);
 delete from guardian_links where student_id=u;
 assert remedial_evaluations('family',u)='[]';
end $$;
\if :{?connected_qa}
reset role;
commit;
\else
rollback;
\endif
select 'PASS remedial pair, exam lifecycle, release and family comparison';
\if :{?connected_qa}
\else
begin;
\ir auto-group-setup.sql
do $$ declare t uuid:=md5('teacher')::uuid; a uuid:=md5('admin')::uuid; b uuid:=md5('reviewer')::uuid;
 e uuid:=gen_random_uuid(); c uuid; k uuid; p uuid;
begin
 perform set_config('request.jwt.claim.sub',t::text,true);
 c:=save_course_edition(e,null,'p2','arabic','Testing','Details','[{"title":"One","lessons":[{"title":"First","body":"A"}]}]',true);
 assert not request_production(e,'Draft','job1','Delivery receipt');
 insert into finance.delegations values(a,c,'offers'),(a,c,'compensation'),(a,c,'payouts'),(b,c,'payouts');
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert decide_course_edition(e,'approve','Approved');
 assert decide_course_edition(e,'publish');
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert request_production(e,'Create content','job1','Delivery receipt');
 assert not request_production(e,'Duplicate','job1','Delivery receipt');
 k:=(production_history(false)->0->>'id')::uuid;
 assert not review_production(k,true,'Self',500);
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert review_production(k,true,'Reviewed',500);
 assert not review_production(k,true,'Repeated',600);
 assert (select count(*) from finance.earnings where production=k)=1;
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert not request_production(e,'Retry','JOB1','Duplicate evidence');
 assert request_production(e,'Second task','job2','Second receipt');
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert review_production((select id from finance.production_reviews where work_reference='job2'),true,'Accepted',400);
 assert (select count(*)=2 from finance.earnings where teacher=t and production is not null);
 select id into e from finance.earnings where production=k;
 assert finance_set_cycle(c,t,now(),1,'daily');
 update finance.earnings set approved_at=now()-interval '1 hour' where id=e;
 assert finance_prepare_settlement(e,'ready') is not null;
 perform set_config('request.jwt.claim.sub',b::text,true);
 p:=finance_approve_payout(e,'approved');
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert finance_record_payout(p,'CONTENT-01','paid');
 assert not finance_record_payout(p,'CONTENT-01','retry');
 assert (select sum(amount_minor) from finance.postings where source in (p,e))=0;
end $$;
rollback;
select 'PASS content request, authorization, settlement and full payout';
\endif
