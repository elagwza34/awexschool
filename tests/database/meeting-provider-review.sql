begin;
\ir auto-group-setup.sql
insert into public.class_sessions(id,teacher_id,title,starts_at,ends_at,status,remedial_class_id)
 values(md5('session')::uuid,md5('teacher')::uuid,'Session',now()+interval '40 minutes',now()+interval '1 hour','scheduled',md5('class')::uuid);
do $$ declare j jsonb; s uuid:=md5('session')::uuid; revision timestamptz;
begin
 j:=claim_meeting_job('google');
 assert finish_meeting_job((j->>'lease')::uuid,'original','https://meet.google.com/abc-defg-hij',null);
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 assert meeting_provider_queue()='[]'::jsonb;
 begin perform approve_meeting_provider(s,now(),'zoom','No');assert false;exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 revision:=(meeting_provider_queue()->0->>'revision')::timestamptz;
 assert not approve_meeting_provider(s,revision,'google','Same');
 assert approve_meeting_provider(s,revision,'zoom','Reviewed');
 assert not approve_meeting_provider(s,revision,'teams','Replay');
 assert not exists(select from session_meetings where session_id=s);
 j:=claim_meeting_job('teams');
 assert j->>'provider'='google' and j->>'next_provider'='zoom' and (j->>'cancelled')::boolean;
 begin
   assert not finish_meeting_job((j->>'lease')::uuid,null,null,'reconcile');
   assert claim_meeting_job('teams') is null;
   assert (meeting_provider_queue()->0->>'state')='reconcile';
   raise exception using errcode='P9001';
 exception when sqlstate 'P9001' then null;end;
 assert finish_meeting_job((j->>'lease')::uuid,'original',null,null);
 j:=claim_meeting_job('teams');
 assert j->>'provider'='zoom' and (j->>'session_id')::uuid=s and j->>'instance' is not null;
 assert not (j->>'cancelled')::boolean and j->>'remote_id' is null;
 assert finish_meeting_job((j->>'lease')::uuid,'replacement','https://zoom.us/j/123456789',null);
 assert exists(select from liveschool_internal.provider_reviews where old_remote='original' and disconnected_at is not null);
 assert (select count(*)=1 from public.session_meetings where session_id=s);
end $$;
rollback;
select 'PASS provider change requires approval, old remote closure and unchanged educational session';
