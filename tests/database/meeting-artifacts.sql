begin;
\ir auto-group-setup.sql
do $$ declare t uuid:=md5('teacher')::uuid; u uuid:=md5('student')::uuid; a uuid:=md5('admin')::uuid;
 g uuid:=md5('group')::uuid; s uuid:=gen_random_uuid(); k uuid; b timestamptz:=now()-interval '2 hours'; events jsonb;
begin
 assert not has_function_privilege('authenticated','public.meeting_source(uuid)','execute');
 assert not has_function_privilege('authenticated','public.recording_source(uuid)','execute');
 insert into class_sessions(id,teacher_id,title,starts_at,ends_at,status,group_id) values(s,t,'Lesson',b,b+interval '1 hour','completed',g);
 insert into public.session_roster_snapshots(session_id,source,captured_by) values(s,'group',t) on conflict do nothing;
 insert into public.session_roster_entries(session_id,student_id,display_name,enrolled_at) values(s,u,'Learner',b);
 insert into liveschool_internal.session_sync(session_id,remote_id,provider,state) values(s,'external','zoom','done');
 insert into liveschool_internal.provider_members values('zoom','signed-user',u,b-interval '1 day');
 events:=jsonb_build_array(jsonb_build_object('identity','signed-user','arrival',b,'departure',b+interval '30 minutes','id','1'),
 jsonb_build_object('identity','unknown','arrival',b,'departure',b+interval '45 minutes','id','2'));
 assert meeting_source(s)->>'remote'='external';
 assert receive_meeting_data(s,'zoom','external',events,'[{"id":"record"}]')='{"imported":1,"unmapped":1,"recordings":1}'::jsonb;
 assert receive_meeting_data(s,'zoom','external',events,'[{"id":"record"}]')->>'imported'='0';
 select id into strict k from liveschool_internal.session_artifacts where session_id=s;
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert not approve_recording(k,true);
 assert not authorize_recording(k);
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert approve_recording(k,true);
 assert recording_source(k)->>'file'='record';
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert not authorize_recording(k);
 insert into group_members(group_id,student_id,enrolled_at) values(g,u,b);
 assert not authorize_recording(k);
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert approve_recording(k,false);
 assert recording_source(k) is null;
end $$;
rollback;
