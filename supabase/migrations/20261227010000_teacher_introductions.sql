-- Additive. Run in a single migration transaction. Existing profiles remain canonical.
set local lock_timeout='4s';
set local statement_timeout='30s';

create table liveschool_internal.intro_settings(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default true, uploads boolean not null default true, external boolean not null default true,
 max_mb integer not null default 100 check(max_mb between 1 and 2048),
 max_seconds integer not null default 180 check(max_seconds between 1 and 86400),
 formats text[] not null default '{mp4,webm}' check(formats <@ array['mp4','webm'] and (not uploads or cardinality(formats)>0)),
 providers text[] not null default '{youtube,vimeo}' check(providers <@ array['youtube','vimeo'] and (not external or cardinality(providers)>0)),
 retention_days integer check(retention_days between 1 and 3650)
);
insert into liveschool_internal.intro_settings default values;
create table liveschool_internal.intro_versions(
 id uuid primary key default gen_random_uuid(),
 teacher uuid not null references public.teacher_profiles(user_id),
 source text not null check(source in ('upload','youtube','vimeo')),
 media text not null,
 state text not null default 'draft' check(state in ('draft','submitted','under_review','published','changes_requested','rejected','unpublished','superseded','discarded')),
 created timestamptz not null default now(), submitted timestamptz, reviewed timestamptz, published timestamptz,
 reviewer uuid check(reviewer<>teacher), reason text check(length(reason)<=500),
 previous uuid, unique(teacher,id), foreign key(teacher,previous) references liveschool_internal.intro_versions(teacher,id),
 duration integer check(duration>0), bytes bigint check(bytes>0), revision text, verified timestamptz,
 limit_seconds integer, changed timestamptz not null default now(),
 check(case source when 'upload' then media in ('mp4','webm') when 'youtube' then media ~ '^[a-zA-Z0-9_-]{11}$' else media ~ '^[1-9][0-9]{4,11}$' end),
 check(state<>'published' or (duration is not null and duration<=limit_seconds and verified is not null and published is not null))
);
create unique index intro_current on liveschool_internal.intro_versions(teacher) where state='published';
create unique index intro_open on liveschool_internal.intro_versions(teacher) where state in ('draft','submitted','under_review');
create index intro_history on liveschool_internal.intro_versions(teacher,created desc);
create table liveschool_internal.intro_events(
 seq bigint generated always as identity primary key, version uuid references liveschool_internal.intro_versions(id),
 actor uuid not null, event text not null, occurred timestamptz not null default clock_timestamp(), details jsonb
);
alter table liveschool_internal.intro_settings enable row level security;
alter table liveschool_internal.intro_versions enable row level security;
alter table liveschool_internal.intro_events enable row level security;
revoke all on liveschool_internal.intro_settings,liveschool_internal.intro_versions,liveschool_internal.intro_events from public,anon,authenticated,service_role;

create function liveschool_internal.intro_eligible(t uuid) returns boolean language sql stable security definer set search_path='' as $$
 select liveschool_internal.messaging_active(t,array['teacher']) and exists(
 select 1 from public.teacher_profiles p join public.subjects s on s.id=p.subject_id
 join auth.users u on u.id=p.user_id where p.user_id=t and s.active and (u.banned_until is null or u.banned_until<=now())
 and u.deleted_at is null and not coalesce(u.raw_app_meta_data?'qa_run',false))
$$;
create function liveschool_internal.intro_actor(r text) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(liveschool_internal.active_request_account() and liveschool_internal.assurance_ok()
 and liveschool_internal.messaging_active(auth.uid(),array[r]) and exists(select from auth.users where id=auth.uid()
 and deleted_at is null and (banned_until is null or banned_until<=now()))
 and (r='admin' or (r='teacher' and liveschool_internal.intro_eligible(auth.uid()))),false)
$$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('teacher-intros','teacher-intros',false,104857600,array['video/mp4','video/webm']);
create function liveschool_internal.intro_insert(k text) returns boolean language sql stable security definer set search_path='' as $$
 select liveschool_internal.intro_actor('teacher') and exists(select from liveschool_internal.intro_versions v
 cross join liveschool_internal.intro_settings s where v.teacher=auth.uid() and v.source='upload' and v.state='draft'
 and v.verified is null and s.enabled and s.uploads and v.media=any(s.formats)
 and k=v.teacher::text||'/'||v.id::text||'.'||v.media)
$$;
revoke all on function liveschool_internal.intro_eligible(uuid),liveschool_internal.intro_actor(text),liveschool_internal.intro_insert(text) from public,anon,authenticated;
grant execute on function liveschool_internal.intro_insert(text) to authenticated;
create policy intro_upload on storage.objects for insert to authenticated with check(bucket_id='teacher-intros' and liveschool_internal.intro_insert(name));
-- Signed, expiring URLs only. No listing, overwriting or deletion by application roles.
create policy intro_no_read on storage.objects as restrictive for select to anon,authenticated using(bucket_id<>'teacher-intros');
create policy intro_no_update on storage.objects as restrictive for update to anon,authenticated using(bucket_id<>'teacher-intros') with check(bucket_id<>'teacher-intros');
create policy intro_no_delete on storage.objects as restrictive for delete to anon,authenticated using(bucket_id<>'teacher-intros');

create function public.intro_config() returns jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(s)-'singleton' from liveschool_internal.intro_settings s where liveschool_internal.intro_actor('teacher') or liveschool_internal.intro_actor('admin')
$$;
create function public.intro_configure(p_config jsonb) returns void language plpgsql security definer set search_path='' as $$
declare c liveschool_internal.intro_settings;
begin
 if not liveschool_internal.intro_actor('admin') then raise exception 'forbidden'; end if;
 select * into c from jsonb_populate_record(null::liveschool_internal.intro_settings,p_config);
 update liveschool_internal.intro_settings set enabled=c.enabled,uploads=c.uploads,external=c.external,max_mb=c.max_mb,
 max_seconds=c.max_seconds,formats=c.formats,providers=c.providers,retention_days=c.retention_days;
 update storage.buckets set file_size_limit=c.max_mb::bigint*1048576,
 allowed_mime_types=array(select 'video/'||f from unnest(c.formats) f) where id='teacher-intros' and not public;
 if not found then raise exception 'bucket unavailable'; end if;
 insert into liveschool_internal.intro_events(actor,event,details) values(auth.uid(),'settings',to_jsonb(c)-'singleton');
end $$;

create function public.intro_draft(p_source text,p_media text) returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid;
begin
 if not liveschool_internal.intro_actor('teacher') or not exists(select from liveschool_internal.intro_settings s where s.enabled
 and ((p_source='upload' and s.uploads and p_media=any(s.formats)) or (s.external and p_source=any(s.providers)))) then raise exception 'not allowed'; end if;
 insert into liveschool_internal.intro_versions(teacher,source,media,previous)
 values(auth.uid(),p_source,p_media,(select id from liveschool_internal.intro_versions where teacher=auth.uid() and state='published')) returning id into k;
 insert into liveschool_internal.intro_events(version,actor,event) values(k,auth.uid(),'draft');
 return k;
end $$;

-- Only the trusted server, after parsing actual media or provider metadata, can attest a draft.
create function public.intro_attest(p_actor uuid,p_id uuid,p_seconds integer,p_bytes bigint,p_revision text)
 returns void language plpgsql security definer set search_path='' as $$
begin
 update liveschool_internal.intro_versions v set verified=now(),duration=p_seconds,bytes=p_bytes,revision=p_revision
 from liveschool_internal.intro_settings s where v.id=p_id and v.teacher=p_actor and v.verified is null and v.state='draft'
 and liveschool_internal.intro_eligible(p_actor) and s.enabled and (p_seconds is null or p_seconds<=s.max_seconds)
 and case when v.source='upload' then s.uploads and v.media=any(s.formats) and p_seconds>0 and p_bytes between 1 and s.max_mb::bigint*1048576
 and exists(select from storage.objects o where o.bucket_id='teacher-intros' and o.name=p_actor::text||'/'||v.id::text||'.'||v.media
 and (o.metadata->>'size')::bigint=p_bytes and o.metadata->>'mimetype'='video/'||v.media)
 else s.external and v.source=any(s.providers) and length(p_revision)>0 and p_bytes is null end;
 if not found then raise exception 'validation failed'; end if;
end $$;
revoke all on function public.intro_attest(uuid,uuid,integer,bigint,text) from public,anon,authenticated;
grant execute on function public.intro_attest(uuid,uuid,integer,bigint,text) to service_role;

create function public.intro_transition(p_id uuid,p_next text,p_reason text default null,p_seconds integer default null)
 returns void language plpgsql security definer set search_path='' as $$
declare v liveschool_internal.intro_versions; c liveschool_internal.intro_settings; a uuid:=auth.uid(); old_id uuid; msg text;
begin
 select * into c from liveschool_internal.intro_settings for share;
 select * into v from liveschool_internal.intro_versions where id=p_id for update;
 if not found then raise exception 'not available'; end if;
 p_reason:=nullif(trim(p_reason),'');
 if p_next in ('submitted','discarded') then
  if not liveschool_internal.intro_actor('teacher') or v.teacher<>a or v.state<>'draft' then raise exception 'not allowed'; end if;
  if p_next='submitted' then
   if not c.enabled or v.verified is null or v.duration>c.max_seconds or
   (v.source='upload' and (not c.uploads or not v.media=any(c.formats) or v.bytes>c.max_mb::bigint*1048576))
   or (v.source<>'upload' and (not c.external or not v.source=any(c.providers))) then raise exception 'invalid draft'; end if;
   update liveschool_internal.intro_versions set submitted=now(),limit_seconds=c.max_seconds where id=p_id;
   insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id,detail)
   select r.user_id,'intro_review',p_id::text,p_id,'فيديو تعريفي جديد للمراجعة' from public.account_roles r
   join auth.users u on u.id=r.user_id where r.role_code='admin' and r.user_id<>a and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and not coalesce(u.raw_app_meta_data?'qa_run',false) and liveschool_internal.messaging_active(r.user_id,array['admin']) on conflict do nothing;
  end if;
 else
  if p_next is null or not liveschool_internal.intro_actor('admin') or a=v.teacher or not (
   (v.state='submitted' and p_next='under_review') or (v.state='under_review' and p_next in ('published','rejected','changes_requested'))
   or (v.state='published' and p_next='unpublished')) then raise exception 'invalid decision'; end if;
  if p_next in ('rejected','changes_requested','unpublished') and p_reason is null then raise exception 'reason required'; end if;
  if p_next='published' then
   if not c.enabled or not liveschool_internal.intro_eligible(v.teacher) or coalesce(v.duration,p_seconds,0) not between 1 and v.limit_seconds
   or (v.source<>'upload' and (not c.external or not v.source=any(c.providers))) then raise exception 'publication blocked'; end if;
   update liveschool_internal.intro_versions set state='superseded',changed=now() where teacher=v.teacher and state='published' returning id into old_id;
   if old_id is not null then insert into liveschool_internal.intro_events(version,actor,event) values(old_id,a,'superseded'); end if;
   update liveschool_internal.intro_versions set duration=coalesce(v.duration,p_seconds),published=now() where id=p_id;
  end if;
  update liveschool_internal.intro_versions set reviewer=a,reviewed=now(),reason=p_reason where id=p_id;
  if p_next<>'under_review' then
   msg:=case p_next when 'published' then 'تم اعتماد ونشر الفيديو التعريفي' when 'unpublished' then 'تم إيقاف نشر الفيديو التعريفي'
    when 'rejected' then 'رُفض الفيديو التعريفي' else 'مطلوب تعديل الفيديو التعريفي' end;
   insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id,detail)
   values(v.teacher,'intro_decision',p_id::text||':'||p_next,p_id,concat_ws(' · ',msg,p_reason)) on conflict do nothing;
  end if;
 end if;
 update liveschool_internal.intro_versions set state=p_next,changed=now() where id=p_id;
 insert into liveschool_internal.intro_events(version,actor,event,details) values(p_id,a,p_next,jsonb_build_object('reason',p_reason,'seconds',p_seconds));
end $$;

create function public.intro_rows(p_admin boolean default false)
returns table(id uuid,teacher uuid,name text,subject text,source text,media text,state text,created timestamptz,submitted timestamptz,
 reviewed timestamptz,published timestamptz,reviewer text,reason text,previous uuid,duration integer,bytes bigint,verified timestamptz,
 limit_seconds integer,revision text,current_id uuid,history jsonb)
language sql stable security definer set search_path='' as $$
 select v.id,v.teacher,t.full_name,s.name,v.source,v.media,v.state,v.created,v.submitted,v.reviewed,v.published,
 p.display_name,v.reason,v.previous,v.duration,v.bytes,v.verified,v.limit_seconds,v.revision,
 (select x.id from liveschool_internal.intro_versions x where x.teacher=v.teacher and x.state='published'),
 (select jsonb_agg(jsonb_build_object('event',e.event,'at',e.occurred) order by e.seq) from liveschool_internal.intro_events e where e.version=v.id)
 from liveschool_internal.intro_versions v join public.teacher_profiles t on t.user_id=v.teacher
 left join public.subjects s on s.id=t.subject_id left join public.profiles p on p.user_id=v.reviewer
 where case when p_admin then liveschool_internal.intro_actor('admin') and v.submitted is not null
 else liveschool_internal.intro_actor('teacher') and v.teacher=auth.uid() and v.state<>'discarded' end
$$;
create index intro_events_version on liveschool_internal.intro_events(version);
create function public.intro_play(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('teacher',v.teacher,'id',v.id,'source',v.source,'media',v.media,'revision',v.revision)
 from liveschool_internal.intro_versions v cross join liveschool_internal.intro_settings c
 where v.id=p_id and v.verified is not null and (v.source<>'upload' or c.retention_days is null or v.state not in ('rejected','changes_requested','superseded','unpublished','discarded') or v.changed+make_interval(days=>c.retention_days)>now()) and (
 (v.state='published' and c.enabled and liveschool_internal.intro_eligible(v.teacher)
 and (v.source='upload' or (c.external and v.source=any(c.providers))))
 or (v.teacher=auth.uid() and liveschool_internal.intro_actor('teacher') and v.state<>'discarded')
 or (v.submitted is not null and liveschool_internal.intro_actor('admin')))
$$;
-- Extend the existing profile decision. Only normalized server-generated WebP data can enter a proposal.
alter table public.teacher_profile_changes add column teaching_method text check(length(teaching_method)<=1200);
create table liveschool_internal.intro_portraits(
 id uuid primary key default gen_random_uuid(),teacher uuid not null, image text not null check(length(image)<=180000),
 proposal uuid unique references public.teacher_profile_changes(id) on delete cascade, created timestamptz not null default now()
);
alter table liveschool_internal.intro_portraits enable row level security;
revoke all on liveschool_internal.intro_portraits from public,anon,authenticated,service_role;
create function public.intro_photo(p_actor uuid,p_image text) returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid;
begin
 if not liveschool_internal.intro_eligible(p_actor) then raise exception 'teacher required'; end if;
 insert into liveschool_internal.intro_portraits(teacher,image) values(p_actor,p_image) returning id into k;
 return k;
end $$;
revoke all on function public.intro_photo(uuid,text) from public,anon,authenticated;
grant execute on function public.intro_photo(uuid,text) to service_role;
create function public.intro_profile(p_name text,p_years integer,p_qualification text,p_phone text,p_bio text,p_method text,p_photo uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid;
begin
 if not liveschool_internal.intro_actor('teacher') then raise exception 'teacher required'; end if;
 k:=public.submit_teacher_identity(p_bio=>p_bio,p_qualification=>p_qualification,p_phone=>p_phone,p_name=>p_name,p_years=>p_years);
 update public.teacher_profile_changes set teaching_method=nullif(trim(p_method),'') where id=k;
 if p_photo is not null then
  update liveschool_internal.intro_portraits set proposal=k where teacher=auth.uid() and id=p_photo and proposal is null;
  if not found then raise exception 'invalid photo'; end if;
 end if;
 return k;
end $$;
create function public.intro_review_photo(p_id uuid) returns text language sql stable security definer set search_path='' as $$
 select image from liveschool_internal.intro_portraits where proposal=p_id and liveschool_internal.intro_actor('admin')
$$;
create function liveschool_internal.intro_publish_photo() returns trigger language plpgsql security definer set search_path='' as $$
declare img text;
begin
 select image into img from liveschool_internal.intro_portraits where proposal=new.id and teacher=new.teacher_id;
 if img is not null and public.replace_teacher_thumbnail(new.teacher_id,img) is not true then raise exception 'photo failed'; end if;
 return new;
end $$;
revoke all on function liveschool_internal.intro_publish_photo() from public,anon,authenticated;
create trigger intro_publish_photo after update of approved on public.teacher_profile_changes for each row
 when(old.reviewed_at is null and new.approved and new.reviewed_at is not null) execute function liveschool_internal.intro_publish_photo();

-- Explicit public projection. No user supplied onboarding values except mapped grade IDs.
create function liveschool_internal.intro_safe(v text) returns text language sql immutable set search_path='' as $$
 select case when v !~* '(@|https?://|www[.]|([0-9٠-٩][[:space:]()+.-]*){8})' then v end
$$;
revoke all on function liveschool_internal.intro_safe(text) from public,anon,authenticated;
create function public.public_teacher_index() returns table(user_id uuid,full_name text,subject text,bio text,portrait_path text,grade_ids text[])
 language sql stable security definer set search_path='' as $$
 select t.user_id,t.full_name,s.name,liveschool_internal.intro_safe(t.bio),
 case when t.portrait_path ~ '^/teachers/[a-z0-9-]+[.]webp$' then t.portrait_path end,
 array(select g.id from public.grades g where jsonb_typeof(t.onboarding_details->'grades')='array' and (t.onboarding_details->'grades')?g.id
 and (exists(select from public.grade_subjects l where l.subject_id=s.id and l.grade_id=g.id and l.academic_year=2026 and l.branch<>'review')
 or (s.category='custom' and not exists(select from public.grade_subjects l where l.subject_id=s.id and l.academic_year=2026))) order by g.position)
 from public.teacher_profiles t join public.subjects s on s.id=t.subject_id
 where (auth.uid() is null or (liveschool_internal.active_request_account() and liveschool_internal.assurance_ok())) and liveschool_internal.intro_eligible(t.user_id) and liveschool_internal.intro_safe(t.full_name) is not null
$$;
create function public.public_teacher_card(p_teacher uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select (to_jsonb(i)-'grade_ids')||jsonb_build_object(
 'qualification',liveschool_internal.intro_safe(t.qualification),'experience_years',t.experience_years,
 'method',(select liveschool_internal.intro_safe(h.teaching_method) from public.teacher_profile_changes h
 where h.teacher_id=p_teacher and h.approved and h.teaching_method is not null order by h.reviewed_at desc limit 1),
 'specialties',array(select distinct s.name||' · '||g.name from liveschool_internal.specializations r
 join public.subjects s on s.id=r.subject and s.active join public.grades g on g.id=r.grade where r.teacher=p_teacher and r.accepted),
 'grades',array(select g.name from public.grades g where g.id=any(i.grade_ids) order by g.position),
 'stages',array(select distinct l.name from public.grades g join public.stages l on l.id=g.stage_id where g.id=any(i.grade_ids)),
 'video',(select v.id from liveschool_internal.intro_versions v cross join liveschool_internal.intro_settings cfg where v.teacher=p_teacher
 and v.state='published' and cfg.enabled and (v.source='upload' or (cfg.external and v.source=any(cfg.providers)))),
 'courses',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'track',c.track,'description',liveschool_internal.intro_safe(c.description),
 'cover_path',c.cover_path,'subject',s.name,'grade',g.name,'stage',l.name) order by c.title)
 from public.courses c left join public.subjects s on s.id=c.subject_id left join public.grades g on g.id=c.grade_id
 left join public.stages l on l.id=g.stage_id where c.teacher_id=p_teacher and c.status='published'),'[]'),
 'services',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'title',r.name,'subject',s.name,'grade',g.name,'end',r.ends_on) order by r.starts_on)
 from public.remedial_classes r join public.subjects s on s.id=r.subject_id and s.active join public.grades g on g.id=r.grade_id
 where r.teacher_id=p_teacher and r.status in ('active','scheduled') and r.ends_on>=current_date and r.proposal_mode='group'
 and liveschool_internal.intro_safe(r.name) is not null),'[]'))
 from public.public_teacher_index() i join public.teacher_profiles t on t.user_id=i.user_id where i.user_id=p_teacher
$$;

revoke all on function public.intro_config(),public.intro_configure(jsonb),public.intro_draft(text,text),
 public.intro_transition(uuid,text,text,integer),public.intro_rows(boolean),public.intro_profile(text,integer,text,text,text,text,uuid),
 public.intro_review_photo(uuid) from public,anon,authenticated,service_role;
grant execute on function public.intro_config(),public.intro_configure(jsonb),public.intro_draft(text,text),
 public.intro_transition(uuid,text,text,integer),public.intro_rows(boolean),public.intro_profile(text,integer,text,text,text,text,uuid),
 public.intro_review_photo(uuid) to authenticated;
revoke all on function public.intro_play(uuid),public.public_teacher_index(),public.public_teacher_card(uuid) from public;
grant execute on function public.intro_play(uuid),public.public_teacher_index(),public.public_teacher_card(uuid) to anon,authenticated;
