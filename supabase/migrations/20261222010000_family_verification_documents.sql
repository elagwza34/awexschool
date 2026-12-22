begin;
set local lock_timeout='3s';
set local statement_timeout='25s';

create table liveschool_internal.family_evidence(
 id uuid primary key default gen_random_uuid(),
 request uuid not null references liveschool_internal.family_requests,
 actor uuid not null, stage text not null check(stage in ('required','submitted','accepted','declined')),
 note text, object_key text unique, previous uuid unique references liveschool_internal.family_evidence,
 recorded timestamptz not null default clock_timestamp(),
 check ((stage='submitted')=(object_key is not null)),
 check (stage='submitted' or (note is not null and length(btrim(note)) between 3 and 500))
);
create unique index family_evidence_first on liveschool_internal.family_evidence(request) where previous is null;
create index family_evidence_request on liveschool_internal.family_evidence(request,recorded);
create table liveschool_internal.family_evidence_reads(
 id bigint generated always as identity primary key,
 document uuid not null references liveschool_internal.family_evidence,
 reviewer uuid not null, accessed timestamptz not null default clock_timestamp()
);
alter table liveschool_internal.family_evidence enable row level security;
alter table liveschool_internal.family_evidence_reads enable row level security;
revoke all on liveschool_internal.family_evidence,liveschool_internal.family_evidence_reads from public,anon,authenticated,service_role;

-- The portal bucket already denies direct writes. No user token may fetch a raw evidence object.
create policy family_evidence_server_only on storage.objects as restrictive for all to anon,authenticated
 using(bucket_id<>'portal-private' or name not like 'family/%')
 with check(bucket_id<>'portal-private' or name not like 'family/%');

create function public.family_evidence_history() returns table(
 id uuid,request uuid,stage text,note text,recorded timestamptz,current_step boolean)
language sql stable security definer set search_path='' as $$
 select e.id,e.request,e.stage,e.note,e.recorded,
 not exists(select from liveschool_internal.family_evidence n where n.previous=e.id)
 from liveschool_internal.family_evidence e join liveschool_internal.family_requests r on r.id=e.request
 where (auth.uid()=r.guardian and liveschool_internal.messaging_active(auth.uid(),array['parent']))
 or (auth.uid()<>r.guardian and auth.uid() is distinct from r.student and liveschool_internal.messaging_active(auth.uid(),array['admin']))
 order by e.recorded,e.id
$$;

create function public.family_evidence_review(p_request uuid,p_previous uuid,p_stage text,p_note text)
returns boolean language plpgsql security definer set search_path='' as $$
declare g uuid; last_step liveschool_internal.family_evidence; event uuid;
begin
 if liveschool_internal.messaging_active(auth.uid(),array['admin']) is not true
 or coalesce(length(btrim(p_note)),0) not between 3 and 500 or p_stage is null
 or p_stage not in ('required','accepted','declined') then return false; end if;
 select guardian into g from liveschool_internal.family_requests where id=p_request and closed is null
 and paired is not null and not removing and guardian<>auth.uid() and student is distinct from auth.uid() for update;
 if not found or liveschool_internal.messaging_active(g,array['parent']) is not true then return false;end if;
 select e.* into last_step from liveschool_internal.family_evidence e where e.request=p_request
 and not exists(select from liveschool_internal.family_evidence n where n.previous=e.id);
 if last_step.id is distinct from p_previous then return false; end if;
 if p_stage='required' then
   if last_step.stage='required' then return false; end if;
 elsif last_step.stage is distinct from 'submitted' or not exists(
   select from liveschool_internal.family_evidence_reads where document=last_step.id and reviewer=auth.uid())
 then return false;end if;
 insert into liveschool_internal.family_evidence(request,actor,stage,note,previous)
 values(p_request,auth.uid(),p_stage,btrim(p_note),p_previous) returning id into event;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 values(g,'family_document_review',event::text,p_request);
 return true;
end $$;

create function public.family_evidence_commit(p_actor uuid,p_request uuid,p_previous uuid,p_key text)
returns boolean language plpgsql security definer set search_path='' as $$
declare event uuid;
begin
 if liveschool_internal.messaging_active(p_actor,array['parent']) is not true or p_key is null
 or p_key !~ ('^family/'||p_request::text||'/[0-9a-f-]{36}[.](png|jpg|pdf)$') then return false; end if;
 perform 1 from liveschool_internal.family_requests where id=p_request and guardian=p_actor and closed is null
 and paired is not null and not removing for update;
 if not found or not exists(select from liveschool_internal.family_evidence e where e.request=p_request
 and e.id=p_previous and e.stage in ('required','declined')
 and not exists(select from liveschool_internal.family_evidence n where n.previous=e.id))
 or not exists(select from storage.objects where bucket_id='portal-private' and name=p_key) then return false;end if;
 insert into liveschool_internal.family_evidence(request,actor,stage,object_key,previous)
 values(p_request,p_actor,'submitted',p_key,p_previous) returning id into event;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'family_document_submitted',event::text,p_request from public.account_roles
 where role_code='admin' and user_id<>p_actor and liveschool_internal.messaging_active(user_id,array['admin']);
 return true;
end $$;

create function public.family_evidence_read(p_document uuid) returns text
language plpgsql security definer set search_path='' as $$
declare k text;
begin
 if liveschool_internal.messaging_active(auth.uid(),array['admin']) is not true then return null;end if;
 select e.object_key into k from liveschool_internal.family_evidence e
 join liveschool_internal.family_requests r on r.id=e.request
 where e.id=p_document and e.stage='submitted' and r.closed is null and r.guardian<>auth.uid()
 and r.student is distinct from auth.uid() and not exists(select from liveschool_internal.family_evidence n where n.previous=e.id)
 for share of r;
 if not found then return null; end if;
 insert into liveschool_internal.family_evidence_reads(document,reviewer) values(p_document,auth.uid());
 return k;
end $$;

create function liveschool_internal.require_family_evidence() returns trigger
language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 if tg_table_name='student_clearances' then target:=new.request; else target:=new.id;end if;
 if exists(select from liveschool_internal.family_evidence e where e.request=target and e.stage<>'accepted'
 and not exists(select from liveschool_internal.family_evidence n where n.previous=e.id))
 then raise exception 'relationship evidence pending'; end if;
 return new;
end $$;
create trigger require_family_evidence before update of decision on liveschool_internal.family_requests
 for each row when(new.decision is true and not new.removing) execute function liveschool_internal.require_family_evidence();
create trigger require_family_clearance_evidence before insert on liveschool_internal.student_clearances
 for each row execute function liveschool_internal.require_family_evidence();

revoke all on function public.family_evidence_commit(uuid,uuid,uuid,text),public.family_evidence_history(),
 public.family_evidence_read(uuid),public.family_evidence_review(uuid,uuid,text,text),
 liveschool_internal.require_family_evidence() from public,anon,authenticated,service_role;
grant execute on function public.family_evidence_history(),public.family_evidence_read(uuid),
 public.family_evidence_review(uuid,uuid,text,text) to authenticated;
grant execute on function public.family_evidence_commit(uuid,uuid,uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
