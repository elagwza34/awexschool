begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $guard$ begin if not not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('claim_meeting_job','finish_meeting_job','meeting_provider_queue','approve_meeting_provider','meeting_source','receive_meeting_data','session_recordings','approve_recording','authorize_recording','recording_source')) then raise exception 'Unexpected existing RPC';end if;end $guard$;
set local lock_timeout='4s';
alter table public.session_meetings drop constraint session_meetings_join_url_check;
alter table public.session_meetings add constraint session_meetings_join_url_check check(length(join_url)<=500 and (
 join_url ~ '^https://meet[.]google[.]com/[a-z]{3}-[a-z]{4}-[a-z]{3}$'
 or join_url ~ '^https://([a-z0-9-]+[.])?zoom[.]us/j/[0-9]{9,11}([?]pwd=[A-Za-z0-9_-]{1,128})?$'
 or join_url ~ '^https://teams[.]microsoft[.]com/l/meetup-join/[a-zA-Z0-9%._-]+/0([?]context=[a-zA-Z0-9%._-]+)?$'
));
create table liveschool_internal.session_sync(
 session_id uuid primary key references public.class_sessions(id),
 provider text check(provider in ('google','zoom','teams')), remote_id text,
 state text not null default 'pending' check(state in ('pending','running','done','rejected','reconcile')),
 lease uuid unique, changed boolean not null default false, updated_at timestamptz not null default clock_timestamp(),
 unique(provider,remote_id)
);
alter table liveschool_internal.session_sync enable row level security;
revoke all on liveschool_internal.session_sync from public,anon,authenticated;
create function liveschool_internal.schedule_sync() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='completed' then return new; end if;
 insert into liveschool_internal.session_sync(session_id) values(new.id) on conflict(session_id) do update set
  changed=session_sync.state='running',updated_at=clock_timestamp(),
  state=case when session_sync.state in ('running','reconcile') then session_sync.state else 'pending' end;
 return new;
end $$;
revoke all on function liveschool_internal.schedule_sync() from public,anon,authenticated;
create trigger schedule_provider after insert or update of starts_at,ends_at,title,status,teacher_id on public.class_sessions
for each row execute function liveschool_internal.schedule_sync();

set local lock_timeout='4s';
alter table liveschool_internal.session_sync
 add column next_provider text check(next_provider in ('zoom','google','teams') and next_provider<>provider),
 add column instance uuid;
create table liveschool_internal.provider_reviews(
 id uuid primary key default gen_random_uuid(), session_id uuid not null references public.class_sessions,
 old_provider text not null, old_remote text not null, replacement text not null,
 approved_by uuid not null references public.profiles(user_id), reason text not null,
 approved_at timestamptz not null default clock_timestamp(), disconnected_at timestamptz
);
alter table liveschool_internal.provider_reviews enable row level security;
revoke all on liveschool_internal.provider_reviews from public,anon,authenticated;
create unique index pending_provider_change on liveschool_internal.provider_reviews(session_id) where disconnected_at is null;

create function public.meeting_provider_queue()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,'start',s.starts_at,
   'current',j.provider,'revision',j.updated_at,'state',j.state,'next',j.next_provider,
   'ready',j.state='done' and j.next_provider is null and j.remote_id is not null
     and s.starts_at>now()+interval '15 minutes') order by s.starts_at,s.id),'[]')
 from public.class_sessions s join liveschool_internal.session_sync j on j.session_id=s.id
 where s.status='scheduled' and s.ends_at>now() and j.provider is not null
 and liveschool_internal.messaging_active(auth.uid(),array['admin'])
$$;
create function public.approve_meeting_provider(p_session uuid,p_revision timestamptz,p_provider text,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare j liveschool_internal.session_sync;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) then raise insufficient_privilege;end if;
 if p_provider is null or p_provider not in ('google','zoom','teams') or coalesce(length(trim(p_reason)),0) not between 1 and 500
 then raise invalid_parameter_value;end if;
 perform 1 from public.class_sessions where id=p_session and status='scheduled'
   and starts_at>clock_timestamp()+interval '15 minutes' for update;
 if not found then return false;end if;
 select * into j from liveschool_internal.session_sync where session_id=p_session for update;
 if not found or j.state<>'done' or j.updated_at is distinct from p_revision or j.next_provider is not null
    or j.provider=p_provider or j.remote_id is null or j.provider is null then return false;end if;
 insert into liveschool_internal.provider_reviews(session_id,old_provider,old_remote,replacement,approved_by,reason)
 values(p_session,j.provider,j.remote_id,p_provider,auth.uid(),trim(p_reason));
 update liveschool_internal.session_sync set state='pending',next_provider=p_provider,
  updated_at=clock_timestamp() where session_id=p_session;
 -- Withdraw platform access immediately. Remote closure requires the worker acknowledgement.
 delete from public.session_meetings where session_id=p_session;
 return true;
end $$;
revoke all on function public.meeting_provider_queue(),public.approve_meeting_provider(uuid,timestamptz,text,text) from public,anon;
grant execute on function public.meeting_provider_queue(),public.approve_meeting_provider(uuid,timestamptz,text,text) to authenticated;
create or replace function public.claim_meeting_job(p_provider text) returns jsonb language plpgsql security definer set search_path='' as $$
declare job liveschool_internal.session_sync; s public.class_sessions;
begin
 if p_provider is null or p_provider not in ('google','zoom','teams') then return null; end if;
 update liveschool_internal.session_sync set state='reconcile',lease=null where state='running' and updated_at<now()-interval '5 minutes';
 select j.* into job from liveschool_internal.session_sync j join public.class_sessions c on c.id=j.session_id
 where j.state='pending' and ((c.status='scheduled' and c.ends_at>now()) or (c.status='cancelled' and j.remote_id is not null))
 and (j.remote_id is not null or not exists(select from public.session_meetings m where m.session_id=c.id))
 order by j.updated_at,j.session_id limit 1 for update of j skip locked;
 if not found then return null; end if;
 select * into strict s from public.class_sessions where id=job.session_id;
 update liveschool_internal.session_sync set state='running',provider=coalesce(provider,p_provider),lease=gen_random_uuid(),
 updated_at=clock_timestamp(),changed=false where session_id=s.id returning * into job;
 return jsonb_build_object('provider',job.provider,'session_id',s.id,'title',s.title,'starts_at',s.starts_at,'ends_at',s.ends_at,
 'remote_id',job.remote_id,'cancelled',s.status='cancelled' or job.next_provider is not null,'next_provider',job.next_provider,'instance',job.instance,'lease',job.lease);
end $$;
create or replace function public.finish_meeting_job(p_lease uuid,p_id text,p_link text,p_failure text) returns boolean
language plpgsql security definer set search_path='' as $$
declare job liveschool_internal.session_sync; phase text;
begin
 select status into phase from public.class_sessions where id=(select session_id from liveschool_internal.session_sync where lease=p_lease) for update;
 select * into job from liveschool_internal.session_sync where state='running' and lease=p_lease for update;
 if not found then return false; end if;
 if p_failure is not null then
  update liveschool_internal.session_sync set state=case when p_failure='rejected' then 'rejected' else 'reconcile' end,
   updated_at=clock_timestamp(),lease=null where lease=p_lease;
  return false;
 end if;
 if nullif(trim(p_id),'') is null or (job.remote_id is not null and p_id<>job.remote_id) then return false; end if;
 if job.next_provider is not null then
   if p_link is not null or job.remote_id is distinct from p_id then return false;end if;
   delete from public.session_meetings where session_id=job.session_id;
   update liveschool_internal.provider_reviews set disconnected_at=clock_timestamp()
    where session_id=job.session_id and disconnected_at is null;
   update liveschool_internal.session_sync set provider=job.next_provider,next_provider=null,remote_id=null,
    state=case when phase='scheduled' then 'pending' else 'done' end,lease=null,changed=false,
    instance=gen_random_uuid(),updated_at=clock_timestamp() where lease=p_lease;
   return true;
 end if;
 if not job.changed and phase='cancelled' then
   delete from public.session_meetings where session_id=job.session_id;
 elsif phase='scheduled' and p_link is not null then
   if job.remote_id is null and exists(select from public.session_meetings where session_id=job.session_id) then
    update liveschool_internal.session_sync set state='reconcile',remote_id=p_id,lease=null where lease=p_lease;
    return false;
   end if;
   insert into public.session_meetings(session_id,join_url) values(job.session_id,p_link)
    on conflict(session_id) do update set join_url=excluded.join_url;
 elsif phase='scheduled' and job.remote_id is null then return false; end if;
 update liveschool_internal.session_sync set state=case when changed then 'pending' else 'done' end, remote_id=p_id,
  updated_at=clock_timestamp(),lease=null where lease=p_lease;
 return true;
end $$;
revoke all on function public.claim_meeting_job(text),public.finish_meeting_job(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.claim_meeting_job(text),public.finish_meeting_job(uuid,text,text,text) to service_role;
create or replace function public.import_presence(p_provider text,p_remote text,p_event text,p_user uuid,p_in timestamptz,p_out timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 insert into liveschool_internal.presence
 select s.id,p_user,p_event,p_in,p_out from liveschool_internal.session_sync j join public.class_sessions s on s.id=j.session_id
 where j.provider=p_provider and j.remote_id=p_remote and j.state='done' and s.status<>'cancelled'
 and p_in<s.ends_at and p_out>s.starts_at and p_out<=clock_timestamp()
 and (p_user=liveschool_internal.executor_for(s.id,s.teacher_id) or exists(select from public.session_roster_entries r where r.session_id=s.id and r.student_id=p_user and (r.enrolled_at is null or r.enrolled_at<=s.starts_at)))
 on conflict do nothing;
 return found;
end $$;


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

revoke all on function public.import_presence(text,text,text,uuid,timestamptz,timestamptz),liveschool_internal.schedule_sync() from public,anon,authenticated,service_role;
revoke all on liveschool_internal.session_sync,liveschool_internal.provider_members,liveschool_internal.session_artifacts,liveschool_internal.provider_reviews from public,anon,authenticated,service_role;
revoke all on function public.claim_meeting_job(p_provider text) from public,anon,authenticated;
grant execute on function public.claim_meeting_job(p_provider text) to service_role;
revoke all on function public.finish_meeting_job(p_lease uuid, p_id text, p_link text, p_failure text) from public,anon,authenticated;
grant execute on function public.finish_meeting_job(p_lease uuid, p_id text, p_link text, p_failure text) to service_role;
revoke all on function public.meeting_provider_queue() from public,anon,service_role;
grant execute on function public.meeting_provider_queue() to authenticated;
revoke all on function public.approve_meeting_provider(p_session uuid, p_revision timestamp with time zone, p_provider text, p_reason text) from public,anon,service_role;
grant execute on function public.approve_meeting_provider(p_session uuid, p_revision timestamp with time zone, p_provider text, p_reason text) to authenticated;
revoke all on function public.meeting_source(p_session uuid) from public,anon,authenticated;
grant execute on function public.meeting_source(p_session uuid) to service_role;
revoke all on function public.receive_meeting_data(p_session uuid, p_provider text, p_remote text, p_events jsonb, p_files jsonb) from public,anon,authenticated;
grant execute on function public.receive_meeting_data(p_session uuid, p_provider text, p_remote text, p_events jsonb, p_files jsonb) to service_role;
revoke all on function public.session_recordings(p_admin boolean) from public,anon,service_role;
grant execute on function public.session_recordings(p_admin boolean) to authenticated;
revoke all on function public.approve_recording(p_id uuid, p_allow boolean) from public,anon,service_role;
grant execute on function public.approve_recording(p_id uuid, p_allow boolean) to authenticated;
revoke all on function public.authorize_recording(p_id uuid) from public,anon,service_role;
grant execute on function public.authorize_recording(p_id uuid) to authenticated;
revoke all on function public.recording_source(p_id uuid) from public,anon,authenticated;
grant execute on function public.recording_source(p_id uuid) to service_role;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('claim_meeting_job','public.claim_meeting_job(p_provider text) -> jsonb','service_role'),
('finish_meeting_job','public.finish_meeting_job(p_lease uuid, p_id text, p_link text, p_failure text) -> boolean','service_role'),
('meeting_provider_queue','public.meeting_provider_queue() -> jsonb','authenticated'),
('approve_meeting_provider','public.approve_meeting_provider(p_session uuid, p_revision timestamp with time zone, p_provider text, p_reason text) -> boolean','authenticated'),
('meeting_source','public.meeting_source(p_session uuid) -> jsonb','service_role'),
('receive_meeting_data','public.receive_meeting_data(p_session uuid, p_provider text, p_remote text, p_events jsonb, p_files jsonb) -> jsonb','service_role'),
('session_recordings','public.session_recordings(p_admin boolean) -> jsonb','authenticated'),
('approve_recording','public.approve_recording(p_id uuid, p_allow boolean) -> boolean','authenticated'),
('authorize_recording','public.authorize_recording(p_id uuid) -> boolean','authenticated'),
('recording_source','public.recording_source(p_id uuid) -> jsonb','service_role'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 if exists(select from unnest(array['liveschool_internal.session_sync'::regclass,'liveschool_internal.provider_members'::regclass,'liveschool_internal.session_artifacts'::regclass,'liveschool_internal.provider_reviews'::regclass]) t cross join unnest(array['authenticated','service_role','anon']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain')) then raise exception 'Private table grant or RLS mismatch';end if;
 if exists(select from public.session_meetings) or exists(select from liveschool_internal.session_sync) or (select count(*) from public.class_sessions)<>5 then raise exception 'Meeting state changed';end if;
end $verify$;
rollback;
select not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('claim_meeting_job','finish_meeting_job','meeting_provider_queue','approve_meeting_provider','meeting_source','receive_meeting_data','session_recordings','approve_recording','authorize_recording','recording_source')) as rolled_back;
