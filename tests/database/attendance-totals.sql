begin;
do $$ declare t uuid:=md5('teacher')::uuid; u uuid:=md5('student')::uuid;
 g uuid:=md5('group')::uuid; s uuid; b timestamptz:='2025-05-01 22:00Z'; v jsonb;
begin
 assert current_database()='qa85_connected';
 assert not has_function_privilege('anon','public.student_attendance_totals(date,date,uuid)','execute');
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert student_attendance_totals(null,null,null) is null;
 for i in 1..18 loop
 s:=gen_random_uuid();
 insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,group_id)
 values(s,t,'Attendance QA',b,b+interval '1 hour',case when i=18 then 'cancelled' else 'completed' end,g);
 insert into public.session_roster_snapshots(session_id,source,captured_by) values(s,'group',t) on conflict do nothing;
 insert into public.session_roster_entries(session_id,student_id,display_name,enrolled_at)
 values(s,u,'Learner',case when i=17 then b+interval '1 minute' else b end);
 if i<=15 then
 insert into public.session_attendance(session_id,student_id,status,teacher_reviewed_at)
 values(s,u,case when i<=10 then 'present' when i<=12 then 'late' when i<=14 then 'absent' else 'excused' end,now());
 end if;
 end loop;
 perform set_config('request.jwt.claim.sub',u::text,true);
 v:=student_attendance_totals('2025-05-02','2025-05-02',null);
 assert v='{"present":10,"late":2,"absent":2,"excused":1,"eligible":16}'::jsonb,v::text;
 assert student_attendance_totals(null,null,s)->>'eligible'='0';
 assert student_attendance_totals('2025-05-02','2025-05-01',null) is null;
 perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
 assert student_attendance_totals('2025-05-02','2025-05-02',null)->>'eligible'='0';
 declare
   sessions uuid[]; p uuid:=md5('parent')::uuid; a uuid:=md5('admin')::uuid;
   k uuid; selected uuid; token uuid:=gen_random_uuid();
 begin
   select array_agg(session_id order by session_id) into sessions from public.session_attendance
     where student_id=u and status='absent';
   assert cardinality(sessions)=2;
   perform set_config('request.jwt.claim.sub',p::text,true);
   assert guardian_academic_request(u,'excuse',jsonb_build_object('sessions',sessions),'Shared reason',token);
   perform set_config('request.jwt.claim.sub',u::text,true);
   assert not submit_operation('excuse',sessions[1],u,'Duplicate',gen_random_uuid());
   foreach selected in array sessions loop
     select id into strict k from liveschool_internal.operational_requests where resource=selected and kind='excuse' and actor=p;
     perform set_config('request.jwt.claim.sub',a::text,true);
     assert not decide_operation(k,true,'Premature');
     perform set_config('request.jwt.claim.sub',t::text,true);
     assert recommend_excuse(k,'Evidence reviewed');
     assert (select status='absent' from public.session_attendance where session_id=selected and student_id=u);
     perform set_config('request.jwt.claim.sub',a::text,true);
     assert decide_operation(k,selected=sessions[1],'Individual decision');
     assert not decide_operation(k,true,'Replay');
     assert (select count(*)=1 from public.in_app_notifications where recipient_id=p and event_key=k::text and event_type='operation_excuse');
   end loop;
   perform set_config('request.jwt.claim.sub',p::text,true);
   assert (select count(*)=2 from jsonb_array_elements(guardian_academic_options(u)->'history') h
     where h->>'reply'='Individual decision' and h->>'kind'='excuse');
   perform set_config('request.jwt.claim.sub',u::text,true);
   v:=student_attendance_totals('2025-05-02','2025-05-02',null);
   assert v='{"present":10,"late":2,"absent":1,"excused":2,"eligible":16}'::jsonb,v::text;
 end;
end $$;
rollback;
select 'PASS SA-16 official roster, Cairo date, incomplete and cross-user totals';
