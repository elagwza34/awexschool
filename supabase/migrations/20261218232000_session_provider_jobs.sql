begin;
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

create function public.claim_meeting_job(p_provider text) returns jsonb language plpgsql security definer set search_path='' as $$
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
 'remote_id',job.remote_id,'cancelled',s.status='cancelled','lease',job.lease);
end $$;
create function public.finish_meeting_job(p_lease uuid,p_id text,p_link text,p_failure text) returns boolean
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
