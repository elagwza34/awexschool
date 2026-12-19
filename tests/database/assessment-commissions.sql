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
 perform exam_submit(k);
 perform set_config('request.jwt.claim.sub',t::text,true);
 perform exam_grade_question(k,2,case when v.phase='initial' then 1 else 2 end,'Reviewed',null);
 begin perform exam_release(k); raise exception 'self release'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin perform exam_release(k);assert false;exception when raise_exception then assert sqlerrm='exam_window_open';end;
 perform pg_sleep_until((select w.closes_at from academic.versions w join academic.attempts att on att.version=w.id where att.id=k));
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
 delete from guardian_links where student_id=u;
 assert remedial_evaluations('family',u)='[]';
 assert (select count(*) from academic.releases where attempt=k)=1;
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
