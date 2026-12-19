begin;
\ir auto-group-setup.sql
do $$ declare t uuid:=md5('teacher')::uuid; a uuid:=md5('admin')::uuid; u uuid:=md5('student')::uuid;
 r uuid:=md5('class')::uuid; c uuid:=md5('c')::uuid; k uuid; s uuid:=gen_random_uuid(); stamp timestamptz:=now()-interval '2 hour';
begin
 assert not has_function_privilege('authenticated','public.replace_teacher_thumbnail(uuid,text)','execute');
 perform set_config('request.jwt.claim.sub',t::text,true);
 k:=submit_teacher_identity('Test professional teacher biography','Degree','01012345678','Teacher alias',0);
 assert k is not null and not review_teacher_profile(k,true,null);
 assert (select full_name is distinct from 'Teacher alias' from teacher_profiles where user_id=t);
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert review_teacher_profile(k,true,null);
 assert (select full_name='Teacher alias' and experience_years=0 from teacher_profiles where user_id=t);
 assert not review_teacher_profile(k,false,'Late');
 assert not replace_teacher_thumbnail(u,'AAAAAAAAAAAAAAAA');
 assert replace_teacher_thumbnail(t,'AAAAAAAAAAAAAAAA');
 assert (select read_teacher_thumbnail(token) is not null from liveschool_internal.teacher_thumbnails where teacher=t);
 insert into finance.delegations values(a,c,'compensation');
 insert into public.remedial_memberships(class_id,student_id,joined_at) values(r,u,stamp-interval '1 day');
 insert into finance.offers(course,remedial_id,title,kind,price_minor,duration_days,available_from,published_at)
 values(c,r,'Remedial','single',200,30,now(),now());
 assert jsonb_array_length(remedial_fee_options())=1;
 k:=issue_remedial_fee(r,t,4567,now()+interval '1 day',null,'Test');
 assert k is not null;
 assert issue_remedial_fee(r,t,9999,now()+interval '2 days',null,'Overlap') is null;
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert teacher_accept_agreement(k);
 assert issue_remedial_fee(r,t,9999,now()+interval '2 days',null,'Self') is null;
 insert into finance.agreements(id,teacher,course,remedial,mode,fixed_minor,starts_at,ends_at,created_by)
 values(s,t,c,r,'fixed',1234,stamp-interval '2 days',now(),a);
 insert into finance.agreement_acceptances values(s,t,stamp-interval '3 days');
 insert into class_sessions(id,teacher_id,title,starts_at,ends_at,status,remedial_class_id)
 values(s,t,'Remedial',stamp,stamp+interval '1 hour','completed',r);
 insert into session_roster_snapshots(session_id,source,captured_by) values(s,'live',t) on conflict do nothing;
 insert into session_roster_entries(session_id,student_id,display_name,enrolled_at) values(s,u,'Learner',stamp) on conflict do nothing;
 assert teacher_review_mark(s,u,'present',null,null);
 assert confirm_execution(s)='approved';
 assert confirm_execution(s)='approved';
 assert (select count(*)=1 and max(amount_minor)=1234 from finance.earnings where session_id=s and teacher=t and agreement=s);
end $$;
select 'PASS identity and independent remedial agreement, execution and retry';
rollback;
