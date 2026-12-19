begin;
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
commit;
