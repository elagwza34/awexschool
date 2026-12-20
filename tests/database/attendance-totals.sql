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
end $$;
rollback;
select 'PASS SA-16 official roster, Cairo date, incomplete and cross-user totals';
