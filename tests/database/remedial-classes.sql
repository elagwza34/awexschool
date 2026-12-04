\set ON_ERROR_STOP on
begin;
insert into auth.users
select id,id::text||'@fixture.test',now() from unnest(array[
 '00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000013',
 '00000000-0000-0000-0000-000000000014','00000000-0000-0000-0000-000000000015','00000000-0000-0000-0000-000000000016',
 '00000000-0000-0000-0000-000000000017']::uuid[]) id;
insert into public.profiles select id,'Fixture account','active' from auth.users;
insert into public.account_roles values
 ('00000000-0000-0000-0000-000000000011','owner'),('00000000-0000-0000-0000-000000000012','manager'),
 ('00000000-0000-0000-0000-000000000013','teacher'),('00000000-0000-0000-0000-000000000014','student'),
 ('00000000-0000-0000-0000-000000000015','student'),('00000000-0000-0000-0000-000000000016','parent'),
 ('00000000-0000-0000-0000-000000000017','teacher');
insert into public.grades values ('fixture-grade','fixture-stage');
insert into public.subjects values ('fixture-subject');
insert into public.teacher_profiles values ('00000000-0000-0000-0000-000000000013','fixture-subject'),('00000000-0000-0000-0000-000000000017','fixture-subject');
insert into public.guardian_links values ('00000000-0000-0000-0000-000000000016','00000000-0000-0000-0000-000000000014');
insert into public.learning_groups(id,name,teacher_id,active) values ('00000000-0000-0000-0000-000000000021','Fixture group','00000000-0000-0000-0000-000000000013',true);
insert into public.group_members values ('00000000-0000-0000-0000-000000000021','00000000-0000-0000-0000-000000000014');
insert into public.courses (id,title,status) values ('00000000-0000-0000-0000-000000000024','Finance-managed course','published');
insert into public.learning_groups (id,name,teacher_id,active,course_id) values
 ('00000000-0000-0000-0000-000000000025','Finance-managed group','00000000-0000-0000-0000-000000000013',true,'00000000-0000-0000-0000-000000000024');
insert into public.group_members values
 ('00000000-0000-0000-0000-000000000025','00000000-0000-0000-0000-000000000014'),
 ('00000000-0000-0000-0000-000000000025','00000000-0000-0000-0000-000000000015');
insert into finance.managed_courses values ('00000000-0000-0000-0000-000000000024',now(),'00000000-0000-0000-0000-000000000011');
insert into finance.legacy_access (course,student,group_id) values
 ('00000000-0000-0000-0000-000000000024','00000000-0000-0000-0000-000000000014','00000000-0000-0000-0000-000000000025');
insert into public.chat_threads (id,kind,group_id) values
 ('00000000-0000-0000-0000-000000000026','group','00000000-0000-0000-0000-000000000025');
insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,group_id) values
 ('00000000-0000-0000-0000-000000000022','00000000-0000-0000-0000-000000000013','Fixture meeting',now()-interval '1 minute',now()+interval '10 minute','scheduled','00000000-0000-0000-0000-000000000021'),
 ('00000000-0000-0000-0000-000000000023','00000000-0000-0000-0000-000000000013','Future meeting',now()+interval '2 hours',now()+interval '3 hours','scheduled','00000000-0000-0000-0000-000000000021');
insert into public.session_roster_entries values ('00000000-0000-0000-0000-000000000022','00000000-0000-0000-0000-000000000014');
insert into public.session_meetings values ('00000000-0000-0000-0000-000000000022','https://meet.google.com/abc-defg-hij');

set local role authenticated;
do $$
declare owner uuid:='00000000-0000-0000-0000-000000000011'; manager uuid:='00000000-0000-0000-0000-000000000012';
  teacher uuid:='00000000-0000-0000-0000-000000000013'; learner uuid:='00000000-0000-0000-0000-000000000014';
  outsider uuid:='00000000-0000-0000-0000-000000000015'; guardian uuid:='00000000-0000-0000-0000-000000000016';
  replacement uuid:='00000000-0000-0000-0000-000000000017'; meeting uuid:='00000000-0000-0000-0000-000000000022';
  future uuid:='00000000-0000-0000-0000-000000000023'; cohort uuid:='00000000-0000-0000-0000-000000000021';
  paid_thread uuid:='00000000-0000-0000-0000-000000000026';
  fixture uuid; thread uuid; message uuid; request uuid:=gen_random_uuid();
begin
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  if exists(select 1 from public.messaging_thread_list() where id=paid_thread) then
    raise exception 'Group member without finance access can list the thread';
  end if;
  begin
    perform public.send_message(paid_thread,gen_random_uuid(),'Fixture group message');
    raise exception 'Group member without finance access can send a message';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',learner::text,true);
  if not exists(select 1 from public.messaging_thread_list() where id=paid_thread) then
    raise exception 'Group member with finance access lost the thread';
  end if;
  perform set_config('request.jwt.claim.sub',manager::text,true);
  begin
    perform public.remedial_save(null,'Fixture class','','','fixture-grade','fixture-subject',current_date,current_date,1);
    raise exception 'Manager granted creation by default';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',owner::text,true);
  if future is distinct from public.manage_class_session_with_meeting(future,cohort,teacher,'Saved future meeting',
    now()+interval '2 hours',60,false,'https://zoom.us/j/123456789') then
    raise exception 'Manual link save did not return session';
  end if;
  begin
    perform public.manage_class_session_with_meeting(future,cohort,teacher,'Must roll back',
      now()+interval '2 hours',60,false,'https://zoom.us/s/123456789?zak=private');
    raise exception 'Host-start link admitted';
  exception when check_violation then null; end;
  perform public.remedial_delegate(manager,'create',true);
  perform public.remedial_delegate(manager,'view',true);
  perform set_config('request.jwt.claim.sub',manager::text,true);
  fixture := public.remedial_save(null,'Fixture class','','','fixture-grade','fixture-subject',current_date,current_date,1);
  begin
    perform public.remedial_assign(fixture,teacher);
    raise exception 'Creation allowed teacher assignment';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',owner::text,true);
  perform public.remedial_assign(fixture,teacher);
  perform public.remedial_member(fixture,learner,true);
  perform public.remedial_member(fixture,learner,true);
  begin
    perform public.remedial_member(fixture,outsider,true);
    raise exception 'Capacity not enforced';
  exception when invalid_parameter_value then null; end;
  perform public.remedial_transition(fixture,'scheduled');
  perform set_config('request.jwt.claim.sub',guardian::text,true);
  if not exists(select 1 from public.remedial_classes where id=fixture) or public.class_session_join_url(meeting) is not null then
    raise exception 'Guardian scope or meeting denial failed';
  end if;
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  if exists(select 1 from public.remedial_classes where id=fixture) or public.class_session_join_url(meeting) is not null then
    raise exception 'Unrelated student access';
  end if;
  perform set_config('request.jwt.claim.sub',learner::text,true);
  if not exists(select 1 from public.remedial_classes where id=fixture) or public.class_session_join_url(meeting) is distinct from 'https://meet.google.com/abc-defg-hij' then
    raise exception 'Member access or scheduled join failed';
  end if;
  perform set_config('request.jwt.claim.sub',owner::text,true);
  perform public.remedial_transition(fixture,'active');
  begin
    perform public.open_remedial_thread(fixture);
    raise exception 'Owner automatically joined private class';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',teacher::text,true);
  if public.class_session_join_url(future) is not null then raise exception 'Future session link disclosed'; end if;
  thread := public.open_remedial_thread(fixture);
  if thread is null or thread is distinct from public.open_remedial_thread(fixture) then raise exception 'Thread not unique'; end if;
  message := public.send_message(thread,request,'Fixture remedial message');
  if message is distinct from public.send_message(thread,request,'Fixture remedial message') then
    raise exception 'Retry duplicated the message';
  end if;
  perform set_config('request.jwt.claim.sub',learner::text,true);
  if not exists(select 1 from public.messaging_thread_list() t where t.id=thread and t.title='Fixture class' and t.unread=1)
    or not exists(select 1 from public.chat_messages where thread_id=thread)
    or not exists(select 1 from public.in_app_notifications where thread_id=thread and event_type='message') then
    raise exception 'Scoped message or notification not persisted';
  end if;
  perform public.mark_message_thread_read(thread,message);
  if not exists(select 1 from public.messaging_thread_list() t where t.id=thread and t.unread=0)
    or not exists(select 1 from public.chat_participants where thread_id=thread and user_id=learner and last_read_message=message) then
    raise exception 'Read state was not persisted';
  end if;
  if public.open_remedial_thread(fixture) is distinct from thread then
    raise exception 'Enrolled student did not open the existing thread';
  end if;
  message := public.send_message(thread,gen_random_uuid(),'Fixture student reply');
  perform set_config('request.jwt.claim.sub',teacher::text,true);
  if not exists(select 1 from public.chat_messages where id=message and sender_id=learner)
    or not exists(select 1 from public.messaging_thread_list() t where t.id=thread and t.unread=1) then
    raise exception 'Student reply or teacher unread state was not persisted';
  end if;
  perform set_config('request.jwt.claim.sub',guardian::text,true);
  if exists(select 1 from public.chat_messages where thread_id=thread) then raise exception 'Guardian entered conversation'; end if;
  begin
    perform public.open_remedial_thread(fixture);
    raise exception 'Guardian opened private class chat';
  exception when insufficient_privilege then null; end;
  begin
    perform public.send_message(thread,gen_random_uuid(),'Guardian fixture message');
    raise exception 'Guardian could send to private class chat';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',owner::text,true);
  perform public.remedial_assign(fixture,replacement);
  perform public.remedial_member(fixture,learner,false);
  perform public.remedial_delegate(manager,'view',false);
  if (select count(*) from public.remedial_memberships where class_id=fixture and removed_at is not null)<>1
    or (select count(*) from public.remedial_activity where class_id=fixture and event='teacher')<>2 then
    raise exception 'Membership or teacher audit history lost';
  end if;
  perform set_config('request.jwt.claim.sub',teacher::text,true);
  if exists(select 1 from public.remedial_classes where id=fixture)
    or exists(select 1 from public.chat_messages where thread_id=thread) then raise exception 'Replaced teacher access'; end if;
  perform set_config('request.jwt.claim.sub',learner::text,true);
  if exists(select 1 from public.remedial_classes where id=fixture)
    or exists(select 1 from public.chat_messages where thread_id=thread)
    or exists(select 1 from public.in_app_notifications where thread_id=thread) then raise exception 'Removed member access'; end if;
  begin
    perform public.send_message(thread,gen_random_uuid(),'Should not persist');
    raise exception 'Removed member could send';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',manager::text,true);
  if exists(select 1 from public.remedial_classes where id=fixture) then raise exception 'Revoked manager access'; end if;
  perform set_config('request.jwt.claim.sub',replacement::text,true);
  if public.open_remedial_thread(fixture) is distinct from thread then
    raise exception 'Newly assigned teacher did not inherit the class conversation';
  end if;
end $$;
reset role;
do $$
begin
  if not exists(select 1 from public.session_meetings m join public.class_sessions s on s.id=m.session_id
    where s.id='00000000-0000-0000-0000-000000000023' and m.join_url='https://zoom.us/j/123456789' and s.title='Saved future meeting')
    then raise exception 'Invalid link did not roll back paired schedule change'; end if;
end $$;
rollback;
