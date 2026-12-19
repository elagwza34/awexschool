begin;
set local lock_timeout='5s';
create table liveschool_internal.provider_members(
 provider text check(provider in ('teams','zoom','google')), external_id text not null,
 participant uuid not null references public.profiles(user_id),verified_at timestamptz not null,
 primary key(provider,external_id),unique(provider,participant));
create table liveschool_internal.session_artifacts(
 id uuid primary key default gen_random_uuid(),session_id uuid not null references public.class_sessions,
 provider text not null,external_id text not null check(length(external_id) between 1 and 512),
 approved_by uuid references public.profiles(user_id),approved_at timestamptz,
 unique(provider,external_id));
create index artifacts_session_idx on liveschool_internal.session_artifacts(session_id);
alter table liveschool_internal.provider_members enable row level security;
alter table liveschool_internal.session_artifacts enable row level security;
revoke all on liveschool_internal.provider_members,liveschool_internal.session_artifacts from public,anon,authenticated;
create function public.meeting_source(p_session uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('provider',j.provider,'remote',j.remote_id,'link',m.join_url,'start',s.starts_at,'end',s.ends_at)
 from liveschool_internal.session_sync j join public.class_sessions s on s.id=j.session_id
 left join public.session_meetings m on m.session_id=s.id
 where j.state='done' and j.remote_id is not null and j.session_id=p_session and s.status<>'cancelled' and s.ends_at<=now()
$$;
create function public.receive_meeting_data(p_session uuid,p_provider text,p_remote text,p_events jsonb,p_files jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare item jsonb; member uuid; received int:=0; unknown_count int:=0; files int:=0;
begin
 perform 1 from public.class_sessions s join liveschool_internal.session_sync j on j.session_id=s.id
 where s.id=p_session and j.state='done' and s.status<>'cancelled' and s.ends_at<=now() and j.provider=p_provider and j.remote_id=p_remote for share of s,j;
 if not found or jsonb_typeof(p_events)<>'array' or jsonb_typeof(p_files)<>'array' then raise exception 'invalid_source'; end if;
 for item in select value from jsonb_array_elements(p_events) loop
   select participant into member from liveschool_internal.provider_members
   where provider=p_provider and external_id=item->>'identity' and verified_at<=(item->>'arrival')::timestamptz;
   if not found then unknown_count:=unknown_count+1;
   elsif public.import_presence(p_provider,p_remote,item->>'id',member,(item->>'arrival')::timestamptz,(item->>'departure')::timestamptz)
   then received:=received+1; end if;
 end loop;
 for item in select value from jsonb_array_elements(p_files) loop
   insert into liveschool_internal.session_artifacts(session_id,provider,external_id)
   values(p_session,p_provider,item->>'id') on conflict do nothing;
   if found then files:=files+1; end if;
 end loop;
 return jsonb_build_object('imported',received,'unmapped',unknown_count,'recordings',files);
end $$;
create function liveschool_internal.can_play(p_session uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.class_sessions s join public.session_roster_entries r on r.session_id=s.id
 left join public.learning_groups g on g.id=s.group_id and g.active
 where s.id=p_session and s.status='completed' and s.ends_at<=now() and r.student_id=auth.uid()
 and (r.enrolled_at is null or r.enrolled_at<=s.starts_at) and liveschool_internal.messaging_active(auth.uid(),array['student'])
 and (exists(select from public.group_members where group_id=g.id and student_id=auth.uid() and finance.access_allowed(auth.uid(),g.course_id,g.id))
 or exists(select from public.remedial_memberships where class_id=s.remedial_class_id and student_id=auth.uid()
 and removed_at is null and finance.remedial_entitled(auth.uid(),class_id))))
$$;
create function public.session_recordings(p_admin boolean default false) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'title',s.title,'start',s.starts_at,'approved',f.approved_at is not null)
 order by s.starts_at desc),'[]'::jsonb) from liveschool_internal.session_artifacts f join public.class_sessions s on s.id=f.session_id
 where s.status='completed' and case when p_admin then liveschool_internal.messaging_active(auth.uid(),array['admin'])
 else f.approved_at is not null and liveschool_internal.can_play(s.id) end
$$;
create function public.approve_recording(p_id uuid,p_allow boolean) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_allow is null or not liveschool_internal.messaging_active(auth.uid(),array['admin']) then return false; end if;
 update liveschool_internal.session_artifacts set approved_by=auth.uid(),approved_at=case when p_allow then clock_timestamp() end
 where id=p_id and (approved_at is null)=p_allow and exists(select from public.class_sessions where id=session_id and status='completed');
 if not found then return false; end if;
 perform finance.log('recording_access',p_id,null,to_jsonb(p_allow),'Recording access decision');
 return true;
end $$;
create function public.authorize_recording(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from liveschool_internal.session_artifacts where id=p_id and approved_at is not null and liveschool_internal.can_play(session_id))
$$;
create function public.recording_source(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('provider',f.provider,'remote',j.remote_id,'file',f.external_id)
 from liveschool_internal.session_artifacts f join liveschool_internal.session_sync j using(session_id)
 where f.id=p_id and f.approved_at is not null and j.provider=f.provider and j.state='done'
$$;
revoke all on function liveschool_internal.can_play(uuid),public.recording_source(uuid),public.meeting_source(uuid),public.receive_meeting_data(uuid,text,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.recording_source(uuid),public.meeting_source(uuid),public.receive_meeting_data(uuid,text,text,jsonb,jsonb) to service_role;
revoke all on function public.session_recordings(boolean),public.approve_recording(uuid,boolean),public.authorize_recording(uuid) from public,anon;
grant execute on function public.session_recordings(boolean),public.approve_recording(uuid,boolean),public.authorize_recording(uuid) to authenticated;
commit;
