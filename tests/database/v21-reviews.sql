begin;
\ir auto-group-setup.sql
do $$ declare t uuid:=md5('teacher')::uuid; u uuid:=md5('student')::uuid; a uuid:=md5('admin')::uuid;
 p uuid:=md5('parent')::uuid; g uuid:=md5('group')::uuid; s uuid:=gen_random_uuid(); k uuid; token uuid:=gen_random_uuid();
begin
 assert not has_table_privilege('authenticated','liveschool_internal.operational_requests','select');
 assert not has_function_privilege('anon','public.operation_history(text,uuid,uuid)','execute');
 insert into public.group_members(group_id,student_id,enrolled_at) values(g,u,now()-interval '3 days');
 insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,group_id)
 values(s,t,'Review',now()-interval '2 hours',now()-interval '1 hour','completed',g);
 insert into session_roster_snapshots(session_id,source,captured_by) values(s,'group',t) on conflict do nothing;
 insert into session_roster_entries(session_id,student_id,display_name,enrolled_at) values(s,u,'Learner',now()-interval '1 day');
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert followup_rules(true,70,null,null) is null;
 assert followup_rules()='{}'::jsonb;
 assert not document_instruction(s,now()-interval '2 hours',now()-interval '1 hour','[]','Self');
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert not document_instruction(s,now()-interval '110 minutes',now()-interval '1 hour','[{}]','Missing endpoints');
 assert document_instruction(s,now()-interval '110 minutes',now()-interval '1 hour',
 jsonb_build_array(jsonb_build_object('begins',now()-interval '90 minutes','ends',now()-interval '80 minutes'),
 jsonb_build_object('begins',now()-interval '85 minutes','ends',now()-interval '75 minutes')),'Late start');
 assert (select sum(upper(w)-lower(w))=interval '35 minutes' from liveschool_internal.required_time r
 cross join lateral unnest(r.educational) w where r.session_id=s);
 assert not document_instruction(s,now()-interval '110 minutes',now()-interval '1 hour','[]','Overwrite');
 assert liveschool_internal.connection(s,u)->>'suggestion' is null;
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert teacher_review_mark(s,u,'absent',null,null);
 assert submit_operation('internal',g,u,'Private',token);
 assert submit_operation('internal',g,u,'Private',token);
 assert not submit_operation('shared',g,u,'Changed',token);
 assert not submit_operation('shared',g,md5('other')::uuid,'Not assigned',gen_random_uuid());
 assert submit_operation('shared',g,u,'Shared',gen_random_uuid());
 assert submit_operation('termination',t,null,'End request',gen_random_uuid());
 assert submit_operation('recommend',g,u,'Consider remedial',gen_random_uuid());
 assert submit_operation('report',g,u,'Period report',gen_random_uuid());
 assert jsonb_array_length(operation_history('teacher',null,g))=4;
 perform set_config('request.jwt.claim.sub',p::text,true);
 assert jsonb_array_length(operation_history('family',u))=1;
 assert operation_history('family',u)->0->>'body'='Shared';
 assert submit_operation('excuse',s,u,'Excuse',gen_random_uuid());
 assert not submit_operation('excuse',s,u,'Duplicate',gen_random_uuid());
 assert operation_history('admin')='[]'::jsonb;
 perform set_config('request.jwt.claim.sub',a::text,true);
 select id into k from liveschool_internal.operational_requests where kind='excuse';
 assert not decide_operation(k,true,'No recommendation');
 assert not recommend_excuse(k,'Not teacher');
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert operation_history('executor',null,s)->0->>'kind'='excuse';
 assert recommend_excuse(k,'Recommend approval');
 assert not recommend_excuse(k,'Duplicate');
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert followup_rules(true,70,null,null)->>'attendance'='70';
 assert jsonb_array_length(operation_history('admin'))=4;
 select id into k from liveschool_internal.operational_requests where kind='termination';
 assert not decide_operation(k,true,'Still teaching');
 assert decide_operation(k,false,'Resolve first');
 for k in select id from liveschool_internal.operational_requests where kind in ('report','recommend','excuse') loop
  assert decide_operation(k,true,'Admin review');
  assert not decide_operation(k,true,'Replay');
 end loop;
 assert (select status from session_attendance where session_id=s)='excused';
 assert not exists(select from public.remedial_memberships where student_id=u);
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert not teacher_review_mark(s,u,'absent','excused','Override');
 assert teacher_service_report(g,null,current_date-1,current_date+1)->0->>'absent'='0';
 perform set_config('request.jwt.claim.sub',p::text,true);
 assert jsonb_array_length(operation_history('family',u))=4;
 assert operation_history('family',u)::text not like '%Private%';
 assert submit_operation('parent_review',u,u,'Review communications on Tuesday',gen_random_uuid());
 assert not submit_operation('parent_review',md5('other')::uuid,md5('other')::uuid,'Other',gen_random_uuid());
 assert operation_history('family',u)->0->>'kind'='parent_review';
 delete from guardian_links where student_id=u;
 assert operation_history('family',u)='[]'::jsonb;
end $$;
rollback;

select 'PASS reviewed excuse, educational time, scoped parent request and revocation';
