begin;
do $$ declare t uuid:=md5('teacher')::uuid; u uuid:=md5('student')::uuid; a uuid:=md5('admin')::uuid;
 g uuid:=md5('group')::uuid; s uuid:=gen_random_uuid(); x uuid:=gen_random_uuid(); b timestamptz:=now()-interval '2 hours';
begin
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert attendance_rules(1,0,1) is null;
 assert not has_function_privilege('authenticated','public.import_presence(text,text,text,uuid,timestamptz,timestamptz)','execute');
 insert into finance.agreements(id,teacher,course,group_id,mode,fixed_minor,starts_at,created_by)
 values(x,t,md5('c')::uuid,g,'fixed',5000,b-interval '2 days',a);
 insert into finance.agreement_acceptances values(x,t,b-interval '3 days');
 for i in 1..2 loop
 s:=gen_random_uuid();
 insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,group_id)
 values(s,t,'Session',b,b+interval '1 hour','completed',g);
 insert into public.session_roster_snapshots(session_id,source,captured_by) values(s,'group',t) on conflict do nothing;
 insert into public.session_roster_entries(session_id,student_id,display_name,enrolled_at) values(s,u,'Learner',b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert confirm_execution(s) is null;
 assert attendance_rules(95,5,12)->>'minimum'='95';
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert confirm_execution(s)='incomplete';
 if i=1 then
 insert into liveschool_internal.session_sync(session_id,remote_id,provider,state) values(s,'m','zoom','done');
 assert import_presence('zoom','m','1',u,b-interval '1 hour',b+interval '25 minutes');
 assert not import_presence('zoom','m','1',u,b,b+interval '25 minutes');
 assert import_presence('zoom','m','2',u,b+interval '20 minutes',b+interval '45 minutes');
 assert import_presence('zoom','m','3',t,b,now());
 assert not import_presence('zoom','m','4',a,b,now());
 assert teacher_session_marks(s)->0->'connection'->>'seconds'='2700';
 assert teacher_session_marks(s)->0->'connection'->>'suggestion'='present';
 assert teacher_review_mark(s,u,'late',null,null);
 assert confirm_execution(s)='approved';
 assert confirm_execution(s)='approved';
 else
 assert teacher_review_mark(s,u,'absent',null,null);
 assert confirm_execution(s)='review';
 declare issue uuid; note uuid; original jsonb; corrected jsonb; period_start date:=date_trunc('month',b at time zone 'Africa/Cairo')::date;
 begin
 assert submit_operation('recommend',g,u,'Practice recommendation',gen_random_uuid());
 assert submit_operation('shared',g,u,'Reviewed note',gen_random_uuid());
 select id into strict note from liveschool_internal.operational_requests where body='Reviewed note';
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert not (operation_history('family',u)::text like '%Reviewed note%');
 begin
   perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
   original:=family_month_archive(u,period_start,true);
   assert jsonb_array_length(original)=1;
   assert exists(select from jsonb_array_elements(original->0->'data'->'attendance') z
      where z->>'service'=g::text and (z->>'absent')::int>0);
   assert not guardian_academic_request(u,'excuse',jsonb_build_object('sessions',jsonb_build_array(s,gen_random_uuid())),'Invalid pair',gen_random_uuid());
   assert not exists(select from liveschool_internal.operational_requests where kind='excuse' and resource=s);
   assert guardian_academic_request(u,'attendance_review',jsonb_build_object('session',s,'desired','late'),'Family dispute',gen_random_uuid());
   select id into strict issue from liveschool_internal.operational_requests where kind='attendance_review' and resource=s;
   perform set_config('request.jwt.claim.sub',u::text,true);
   assert not object_to_mark(s,'late','Concurrent student appeal',gen_random_uuid());
   assert not review_mark_dispute(issue,'correct','Self');
   perform set_config('request.jwt.claim.sub',t::text,true);
   assert review_mark_dispute(issue,'reject','Verify');
   perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
   assert guardian_academic_request(u,'escalate',jsonb_build_object('id',issue),null,gen_random_uuid());
   assert not guardian_academic_request(u,'escalate',jsonb_build_object('id',issue),null,gen_random_uuid());
   perform set_config('request.jwt.claim.sub',a::text,true);
   assert decide_operation(issue,true,'Confirmed');
   assert not decide_operation(issue,true,'Repeat');
   assert (select count(*)=1 from public.session_attendance_events where session_id=s and student_id=u
     and previous_status='absent' and new_status='late' and marked_by=a and marked_at is not null and correction_reason='Review '||issue::text);
   assert (select count(*)=1 from public.in_app_notifications where recipient_id=md5('parent')::uuid
      and source_id=s and event_type='attendance_changed' and event_key=issue::text);
   perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
   assert exists(select from jsonb_array_elements(guardian_academic_options(u)->'marks') z
     where z->>'session'=s::text and z->>'status'='late');
   assert exists(select from jsonb_array_elements(learner_periods(u)) z where (z->>'late')::int>=1);
   assert exists(select from jsonb_array_elements(guardian_academic_options(u)->'history') z
     where z->>'id'=issue::text and z->>'reply'='Confirmed' and z->'correction'->>'previous'='absent'
      and z->'correction'->>'current'='late' and (z->'correction'->>'at')::timestamptz is not null);
   corrected:=family_month_archive(u,period_start,true);
   assert corrected->1=original->0 and corrected->0->>'previous'=original->0->>'id';
   assert corrected->0->'data'->'attendance'<>original->0->'data'->'attendance';
   assert corrected=family_month_archive(u,period_start,true);
   assert (select count(*)=1 from public.in_app_notifications where recipient_id=md5('parent')::uuid
       and learner_id=u and source_id=u and event_type='academic_update'
       and event_key='family-report:'||(corrected->0->>'id')||':'||u::text);
   update public.guardian_links set guardian_access=array['finance'] where guardian_id=md5('parent')::uuid and student_id=u;
   assert family_month_archive(u,period_start,false) is null;
   assert guardian_academic_options(u) is null;
   assert coalesce(learner_periods(u),'[]')='[]';
   perform set_config('request.jwt.claim.sub',u::text,true);
   assert exists(select from jsonb_array_elements(learner_periods(u)) z where (z->>'late')::int>=1);
   raise sqlstate 'P9998';
 exception when sqlstate 'P9998' then null;end;
 assert object_to_mark(s,'late','Check arrival',gen_random_uuid());
 select id into strict issue from liveschool_internal.operational_requests where kind='attendance_review' and resource=s;
 assert not review_mark_dispute(issue,'correct','Self');
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert review_mark_dispute(issue,'reject','No proof');
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert review_mark_dispute(issue,'escalate',null);
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert decide_operation(issue,true,'Verified arrival');
 assert decide_operation(note,true,'Reviewed');
 select id into strict note from liveschool_internal.operational_requests where body='Practice recommendation';
 -- Same authenticated parent before approval, after approval, and after each scope change.
 perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
 assert guardian_home_alerts(u)->>'recommendation'='false';
 assert guardian_recommendations(u)='[]'::jsonb;
 assert not guardian_recommendation_choice(u,note,'saved');
 assert guardian_home_alerts(md5('other')::uuid) is null;
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert guardian_home_alerts(u) is null;
 assert decide_operation(note,true,'Eligible');
 perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
 assert guardian_home_alerts(u)->>'recommendation'='true';
 assert not guardian_home_alerts(u)::text like '%Practice%';
 update public.guardian_links set guardian_access=array['academic'] where guardian_id=md5('parent')::uuid and student_id=u;
 assert guardian_home_alerts(u)='{"recommendation":true}'::jsonb;
 assert guardian_day_summary(u)->>'rate' is null;
 assert not guardian_recommendation_choice(u,note,'saved');
 update public.guardian_links set guardian_access=array['finance'] where guardian_id=md5('parent')::uuid and student_id=u;
 assert not (guardian_home_alerts(u)?'recommendation');
 assert guardian_day_summary(u) is null and family_learning_report(u) is null;
 update public.guardian_links set guardian_access='{}' where guardian_id=md5('parent')::uuid and student_id=u;
 assert guardian_home_alerts(u)='{}'::jsonb;
 assert guardian_recommendations(u) is null;
 assert not guardian_recommendation_choice(u,note,'declined');
 update public.guardian_links set guardian_access=null where guardian_id=md5('parent')::uuid and student_id=u;
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert learner_periods(u)='[]'::jsonb;
 assert family_learning_report(u) is null;
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert jsonb_array_length(family_learning_report(u)->'notes')>=1;
 assert recommendation_choice(note,'interested');
 assert jsonb_typeof(recommended_bookings())='array';
 perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
 assert guardian_home_alerts(u)->>'recommendation'='false';
 -- PA-04-01. Student and parent share the most recent decision, never a grade change.
 declare prior jsonb:=family_learning_report(u)->'results'; sibling uuid:=md5('other')::uuid;
 begin
   insert into public.guardian_links(guardian_id,student_id) values(md5('parent')::uuid,sibling);
   assert guardian_recommendations(sibling)='[]'::jsonb;
   assert not guardian_recommendation_choice(sibling,note,'saved');
   delete from public.guardian_links where guardian_id=md5('parent')::uuid and student_id=sibling;
   assert guardian_recommendations(u)->0->>'choice'='interested';
   assert not guardian_recommendation_choice(u,note,'interested');
   assert guardian_recommendation_choice(u,note,'saved');
   assert guardian_recommendation_choice(u,note,'saved');
   assert (select count(*)=1 from liveschool_internal.guardian_choice_actors where guardian=auth.uid());
   assert guardian_recommendation_choice(u,note,'declined');
   assert guardian_recommendations(u)->0->>'choice'='declined';
   assert (family_learning_report(u)->'results') is not distinct from prior;
   perform set_config('request.jwt.claim.sub',u::text,true);
   assert not guardian_recommendation_choice(u,note,'saved');
   assert exists(select from jsonb_array_elements(operation_history('family',u)) entry where entry->>'id'=note::text and entry->>'choice'='declined');
 end;
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert recommendation_choice(note,'saved');
 assert recommendation_choice(note,'declined');
 assert exists(select from jsonb_array_elements(learner_periods(u)) periods where (periods->>'late')::int>=1);
 assert operation_history('family',u)::text like '%Reviewed note%';
 assert (select status='late' from public.session_attendance where student_id=u and session_id=s);
 perform set_config('request.jwt.claim.sub',t::text,true);
 end;
 end if;
 end loop;
 assert (select count(*) from finance.earnings where agreement=x)=2;
 assert exists(select from public.group_members where group_id=g and student_id=u);
 assert jsonb_array_length(teacher_export('excel',null,null,null,null))>=2;
 assert jsonb_array_length(teacher_export('print',g,null,current_date-2,current_date+1))=1;
 assert (select count(*) from liveschool_internal.teacher_exports where actor=t)=2;
 assert (select count(*) from finance.postings p join finance.earnings e on e.id=p.source where e.agreement=x and p.amount_minor=5000)=1;
end $$;

commit;
select 'QA85 verified session, attendance, earning';
begin;
do $$ declare k uuid; u uuid:=md5('student')::uuid; t uuid:=md5('teacher')::uuid;
begin
 perform set_config('request.jwt.claim.sub',t::text,true);
 k:=publish_group_homework(md5('group')::uuid,'QA85 practice','Submit answer',current_date+1,false);
 assert k is not null;
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert not has_function_privilege('anon','public.student_homework_draft(uuid,text,integer)','execute');
 assert not has_table_privilege('authenticated','liveschool_internal.student_homework_drafts','select');
 assert student_homework_draft(k,'draft',0)->>'revision'='1';
 assert student_homework_draft(k,'stale',0) is null;
 assert student_homework_draft(k,'revised',1)->>'revision'='2';
 assert student_homework_draft(k,'stale',1) is null;
 assert not exists(select from course_assignment_submissions where assignment_id=k);
 perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
 assert student_homework_draft(k,null,0) is null;
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert student_homework_draft(k,null,0)->>'answer'='revised';
 insert into course_assignment_submissions(assignment_id,student_id,response) values(k,u,'QA85 answer');
 assert student_homework_draft(k,'after submission',2) is null;
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert teacher_homework_responses(k)->0->>'response'='QA85 answer';
 assert teacher_assignment_write('review',k,p_student=>u,p_feedback=>'QA85 reviewed')=k;
 assert teacher_homework_responses(k)->0->>'feedback'='QA85 reviewed';
 declare ticket uuid;
 begin
 begin
   declare g uuid:=md5('parent')::uuid; case_id uuid; due date:=current_date+3;
   begin
     update public.group_members set enrolled_at=now()-interval '6 days' where group_id=md5('group')::uuid and student_id=u;
     update public.course_assignments set due_on=current_date-1 where id=k;
     perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
     assert not request_homework_exception(k,u,'Unrelated learner');
     perform set_config('request.jwt.claim.sub',g::text,true);
     assert request_homework_exception(k,u,'Family review');
     assert not request_homework_exception(k,u,'Repeated');
     select id into strict case_id from homework_exception_list(u) where task=k;
     assert not review_homework_exception(case_id,true,due,'Self');
     update public.guardian_links set guardian_access=array['finance'] where guardian_id=g and student_id=u;
     update public.guardian_links set guardian_access=null where guardian_id=g and student_id=u;
     perform set_config('request.jwt.claim.sub',t::text,true);
     assert not review_homework_exception(case_id,true,due,'Stale');
     perform set_config('request.jwt.claim.sub',u::text,true);
     assert request_homework_exception(k,u,'Review please');
     perform set_config('request.jwt.claim.sub',t::text,true);
     select id into strict case_id from homework_exception_list(null) where task=k;
     assert review_homework_exception(case_id,false,null,'Rejected');
     assert not review_homework_exception(case_id,true,due,'Already rejected');
     perform set_config('request.jwt.claim.sub',g::text,true);
     assert request_homework_exception(k,u,'Further details');
     perform set_config('request.jwt.claim.sub',t::text,true);
     select id into strict case_id from homework_exception_list(null) where task=k;
     assert not review_homework_exception(case_id,true,current_date-1,'Invalid');
     assert review_homework_exception(case_id,true,due,'Approved');
     assert not review_homework_exception(case_id,true,due,'Again');
     assert liveschool_internal.extended_homework_day(k,u)=due;
     assert liveschool_internal.extended_homework_day(k,md5('other')::uuid) is null;
     assert (select count(*)=2 from public.in_app_notifications where event_key=case_id::text and event_type='homework_exception_reply');
     perform set_config('request.jwt.claim.sub',u::text,true);
     ticket:=(homework_revisions(k,u)->>'permission')::uuid;
     assert replace_homework(k,ticket,'Extended answer');
     assert (select due_on=current_date-1 from public.course_assignments where id=k);
     assert not replace_homework(k,ticket,'Replayed answer');
     assert homework_revisions(k,u)->'versions'->0->>'feedback'='QA85 reviewed';
     raise sqlstate 'P9985';
   end;
 exception when sqlstate 'P9985' then null;end;
 assert permit_revision(k,u,(teacher_homework_responses(k)->0->>'submitted')::timestamptz);
 select (homework_revisions(k,u)->>'permission')::uuid into ticket;
 assert ticket is not null;
 perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
 assert homework_revisions(k,u) is null;
 assert not replace_homework(k,ticket,'Different learner');
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert replace_homework(k,ticket,'Revised submission');
 assert not replace_homework(k,ticket,'Second use');
 assert homework_revisions(k,u)->'versions'->0->>'feedback'='QA85 reviewed';
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert teacher_homework_responses(k)->0->>'response'='Revised submission';
 assert teacher_assignment_write('review',k,p_student=>u,p_feedback=>'Revised feedback')=k;
 end;
end $$;
commit;
select 'QA85 verified homework submission';
begin;
\ir prepare-pair.sql

do $$
declare r uuid:=md5('class')::uuid; u uuid:=md5('student')::uuid; a uuid:=md5('admin')::uuid;
 c uuid:=md5('c')::uuid; price uuid; req uuid:=gen_random_uuid(); x uuid:=gen_random_uuid();
 y uuid:=gen_random_uuid(); z uuid:=gen_random_uuid(); head uuid; payment uuid; method uuid:=gen_random_uuid();
begin
 method:=current_setting('fixture.method')::uuid;
 insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,remedial_class_id)
 select id,md5('teacher')::uuid,'Support',now()+n*interval '1 day',now()+n*interval '1 day'+interval '1 hour','scheduled',r
 from unnest(array[x,y,z]) with ordinality q(id,n);
 perform set_config('request.jwt.claim.sub',u::text,true);
 begin perform publish_session_price(c,r,2500,30,'Pricing');assert false;exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 price:=publish_session_price(c,r,2500,30,'Approved unit');
 perform public.remedial_member(r,u,true);
 perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
 assert remedial_booking_options(r) is null;
 begin perform book_remedial_sessions(r,price,array[x],req);assert false;exception when raise_exception then assert sqlerrm='sessions_unavailable';end;
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert jsonb_array_length(remedial_booking_options(r)->'sessions')=3;
 begin perform book_remedial_sessions(r,price,array[x,x],req);assert false;exception when invalid_parameter_value then null;end;
 perform set_config('fixture.basket',array[x,y,z,req,price,method]::text,true);
end $$;
savepoint guardian_sessions;
do $$
declare r uuid:=md5('class')::uuid; u uuid:=md5('student')::uuid; a uuid:=md5('admin')::uuid;
 vals uuid[]:=current_setting('fixture.basket')::uuid[];
 x uuid:=vals[1]; y uuid:=vals[2];req uuid:=vals[4];price uuid:=vals[5];method uuid:=vals[6];head uuid;payment uuid;
begin
 begin
   declare p uuid:=md5('parent')::uuid; basket jsonb; q jsonb; ids uuid[];
   begin
    perform set_config('request.jwt.claim.sub',p::text,true);
    -- Existing classes overlap the first fixture slot. Use separate dates for successful checkout.
    update public.class_sessions set starts_at=starts_at+interval '21 days',ends_at=ends_at+interval '21 days' where id in(x,y);
    assert exists(select from jsonb_array_elements(family_session_choices()) j where j->>'offer'=price::text);
    select jsonb_agg(jsonb_build_object('class',r,'offer',price,'student',u,'session',id,'price','2500')) into basket from unnest(array[x,y]) id;
    q:=family_service_quote(basket);
    assert jsonb_array_length(q)=2,concat('Quote ',q,' choices ',family_session_choices());
    assert family_service_quote(basket||basket) is null;
    ids:=checkout_family_services(req,basket,q);
    assert cardinality(ids)=2 and checkout_family_services(req,basket,q)=ids;
    select distinct first_paid_item into strict head from booking_payment_summary() where total_minor='5000';
    payment:=finance_submit_payment(head,method,'FAMILYSESSION',gen_random_uuid());
    perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
    assert finance_review_payment(payment,'Reviewed');
    perform set_config('request.jwt.claim.sub',a::text,true);
    assert finance_settle_payment(payment,true,5000,'Confirmed');
    perform set_config('fixture.purchase',(ids||payment)::text,true);
   end;
 end;
end $$;
do $$
declare r uuid:=md5('class')::uuid; u uuid:=md5('student')::uuid; p uuid:=md5('parent')::uuid;
 vals uuid[]:=current_setting('fixture.basket')::uuid[]; paid uuid[]:=current_setting('fixture.purchase')::uuid[];
 x uuid:=vals[1]; y uuid:=vals[2]; z uuid:=vals[3];ids uuid[]:=paid[1:2];payment uuid:=paid[3];
begin
    assert finance.session_entitled(u,r,x) and finance.session_entitled(u,r,y);
    assert not finance.session_entitled(p,r,x);
    assert not finance.session_entitled(u,r,z);
    assert not finance_settle_payment(payment,true,5000,'Retry');
    assert (select sum(amount_minor)=5000 from finance.postings where order_id=any(ids) and kind='collection');
    assert (select count(*)=2 from finance.entitlements where order_id=any(ids) and student=u);
    assert not has_function_privilege('authenticated','finance.book_sessions_for(uuid,uuid,uuid,uuid[],uuid)','execute');
    assert not has_function_privilege('anon','public.checkout_family_services(uuid,jsonb,jsonb)','execute');
end $$;
rollback to guardian_sessions;
do $$
declare r uuid:=md5('class')::uuid; u uuid:=md5('student')::uuid; a uuid:=md5('admin')::uuid;
 vals uuid[]:=current_setting('fixture.basket')::uuid[];
 x uuid:=vals[1]; y uuid:=vals[2];z uuid:=vals[3];req uuid:=vals[4];price uuid:=vals[5];method uuid:=vals[6];head uuid;payment uuid;
begin
 assert book_remedial_sessions(r,price,array[x,y],req)=req;
 assert book_remedial_sessions(r,price,array[y,x],req)=req;
 assert jsonb_array_length(remedial_booking_options(r)->'sessions')=1;
 assert not finance.session_entitled(u,r,x);
 select distinct first_paid_item into strict head from booking_payment_summary() where total_minor='5000';
 payment:=finance_submit_payment(head,method,'SUPPORT',gen_random_uuid());
 perform set_config('request.jwt.claim.sub',md5('reviewer')::uuid::text,true);
 assert finance_review_payment(payment,'Reviewed');
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin
   update public.class_sessions set status='cancelled' where id=y;
   perform finance_settle_payment(payment,true,5000,'Confirmed');assert false;
 exception when raise_exception then assert sqlerrm='session_reconciliation_required';end;
 assert not finance.session_entitled(u,r,x);
 assert finance_settle_payment(payment,true,5000,'Confirmed');
 assert (select count(*)=4 from finance.entitlements where student=u);
 perform set_config('fixture.sessions',array[x,y,z]::text,true);
end $$;
-- Access starts at the actual confirmation timestamp, after the preceding statement began.
do $$
declare ids uuid[]:=current_setting('fixture.sessions')::uuid[];
 x uuid:=ids[1]; y uuid:=ids[2]; z uuid:=ids[3]; r uuid:=md5('class')::uuid;
 c uuid:=md5('c')::uuid;u uuid:=md5('student')::uuid; refund uuid; paid uuid;
begin
 assert finance.session_entitled(u,r,x) and finance.session_entitled(u,r,y);
 assert not finance.session_entitled(u,r,z);
end $$;
commit;
select 'QA85 verified prepaid sessions';

select 'PASS moderated observations, attendance escalation, recommendation response, revision and history';
