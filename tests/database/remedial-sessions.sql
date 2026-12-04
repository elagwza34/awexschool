begin;
create trigger session_roster_capture after insert on public.class_sessions
  for each row execute function liveschool_internal.capture_session_roster_on_insert();
insert into auth.users values
 ('00000000-0000-0000-0000-000000000041','owner-session@example.test',now()),
 ('00000000-0000-0000-0000-000000000042','teacher-session@example.test',now()),
 ('00000000-0000-0000-0000-000000000043','student-session@example.test',now()),
 ('00000000-0000-0000-0000-000000000044','guardian-session@example.test',now());
insert into public.profiles(user_id,display_name,status) select id,email,'active' from auth.users;
insert into public.account_roles values
 ('00000000-0000-0000-0000-000000000041','owner'),
 ('00000000-0000-0000-0000-000000000042','teacher'),
 ('00000000-0000-0000-0000-000000000043','student'),
 ('00000000-0000-0000-0000-000000000044','parent');
insert into public.guardian_links values
 ('00000000-0000-0000-0000-000000000044','00000000-0000-0000-0000-000000000043');
insert into public.grades(id,stage_id) values ('session-grade','session-stage');
insert into public.subjects values ('session-subject');
insert into public.teacher_profiles values ('00000000-0000-0000-0000-000000000042','session-subject');
do $$
<<remedial_session_test>>
declare
  owner_id uuid:='00000000-0000-0000-0000-000000000041';
  teacher_id uuid:='00000000-0000-0000-0000-000000000042';
  student_id uuid:='00000000-0000-0000-0000-000000000043';
  class_id uuid;
  session_id uuid;
  start_time timestamptz:=clock_timestamp()+interval '1 day';
begin
  if not exists(select 1 from public.class_sessions s join public.session_attendance a on a.session_id=s.id
    where s.id='00000000-0000-0000-0000-000000000051' and s.remedial_class_id is null
      and s.group_id='00000000-0000-0000-0000-000000000050' and s.title='Existing group session'
      and s.status='completed' and a.status='present') then
    raise exception 'Existing group session or attendance was changed';
  end if;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  class_id:=public.remedial_save(null,'Session fixture','','','session-grade','session-subject',current_date,current_date+3,10);
  perform public.remedial_assign(class_id,teacher_id);
  perform public.remedial_member(class_id,student_id,true);
  perform public.remedial_transition(class_id,'scheduled');
  perform public.remedial_transition(class_id,'active');
  session_id:=public.manage_remedial_session(class_id,null,'Fixture session',start_time,60,'save','https://zoom.us/j/123456789');
  if not exists(select 1 from public.session_roster_entries r where r.session_id=remedial_session_test.session_id and r.student_id=remedial_session_test.student_id)
    then raise exception 'Remedial roster missing'; end if;

  perform set_config('request.jwt.claim.sub',teacher_id::text,true);
  begin
    perform public.manage_remedial_session(class_id,null,'Denied',start_time,60,'save',null);
    raise exception 'Teacher could schedule';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',student_id::text,true);
  if not liveschool_internal.can_access_attendance_session(session_id) or public.class_session_join_url(session_id) is not null
    then raise exception 'Student schedule or early join gate failed'; end if;
  set local role authenticated;
  if not exists(select 1 from public.class_sessions s where s.id=session_id) then
    raise exception 'Eligible student denied by session RLS';
  end if;
  reset role;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  begin
    perform public.manage_class_session(session_id,null,null,null,null,null,true);
    raise exception 'Group RPC modified a remedial session';
  exception when check_violation then null; end;
  perform public.manage_remedial_session(class_id,session_id,'Rescheduled',start_time+interval '2 hours',60,'save',null);
  perform public.manage_remedial_session(class_id,session_id,null,null,null,'cancel',null);
  if not exists(select 1 from public.class_sessions s where s.id=session_id and s.status='cancelled' and s.group_id is null)
    then raise exception 'Cancellation failed'; end if;
  session_id:=public.manage_remedial_session(class_id,null,'Attendance session',start_time,60,'save','https://meet.google.com/abc-defg-hij');
  update public.class_sessions set starts_at=clock_timestamp()-interval '10 minutes',
    ends_at=clock_timestamp()+interval '50 minutes' where id=session_id;
  update public.remedial_memberships set joined_at=clock_timestamp()-interval '1 day'
    where remedial_memberships.class_id=remedial_session_test.class_id;
  perform set_config('request.jwt.claim.sub',student_id::text,true);
  if public.class_session_join_url(session_id) is distinct from 'https://meet.google.com/abc-defg-hij' then
    raise exception 'Eligible student could not join active meeting';
  end if;
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000044',true);
  set local role authenticated;
  if not exists(select 1 from public.class_sessions s where s.id=session_id)
    or public.class_session_join_url(session_id) is not null then
    raise exception 'Guardian schedule or meeting denial failed';
  end if;
  reset role;
  perform set_config('request.jwt.claim.sub',teacher_id::text,true);
  if not public.record_session_attendance(session_id,student_id,'late')
    or not public.record_session_attendance(session_id,student_id,'present')
    or not public.record_session_attendance(session_id,student_id,'present') then
    raise exception 'Teacher attendance or correction failed';
  end if;
  if (select count(*) from public.session_attendance_events a where a.session_id=remedial_session_test.session_id)<>2
    or not exists(select 1 from public.session_attendance a where a.session_id=remedial_session_test.session_id and a.status='present') then
    raise exception 'Attendance correction or idempotency failed';
  end if;
end $$;
rollback;
