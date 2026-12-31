begin;
set local lock_timeout='3s';
set local statement_timeout='25s';

-- Preserve the existing directory RPC and all historical filters for older clients.
create function public.teacher_application_queue(p_tab text,p_query text,p_filter text,p_stage text,p_subject text)
returns table(id uuid,name text,email text,phone text,roles text,state text,registered timestamptz,verified boolean,
 last_seen timestamptz,subject text,stages text,profile text)
language sql stable security definer set search_path='' as $$
 select d.* from public.admin_people_rows('applications',p_query,'all',p_stage,p_subject) d
 join public.teacher_applications a on a.id=d.id
 where liveschool_internal.people_admin() and p_tab='applications' and case p_filter
 when 'new' then a.status='pending' and a.teacher_user_id is null
 when 'review' then a.status='accepted' and a.teacher_user_id is null
 when 'activated' then a.status='accepted' and a.teacher_user_id is not null
 else false end
$$;

create table liveschool_internal.evidence_events(
 id bigint generated always as identity primary key,
 application uuid not null references public.teacher_applications(id),
 item text not null check(item in ('photo','cv','card','degree','experienceProof','training')),
 actor uuid not null references auth.users(id),
 action text not null check(action in ('approved','rejected','replace','submitted')),
 reason text not null check(length(reason)<=500),
 attachment jsonb,
 recorded_at timestamptz not null default clock_timestamp(),
 check ((action='submitted')=(attachment is not null)),
 check (attachment is null or octet_length(attachment::text)<=7340032)
);
create index evidence_history on liveschool_internal.evidence_events(application,item,id desc);
alter table liveschool_internal.evidence_events enable row level security;
revoke all on liveschool_internal.evidence_events from public,anon,authenticated,service_role;

create function liveschool_internal.onboarding_actor(ref uuid) returns uuid
language sql stable security definer set search_path='' as $$
 select coalesce(a.requester_id,r.actor) from public.teacher_applications a
 left join public.teacher_intake_records r on r.kind='application' and r.reference=a.id
 where a.id=ref and (r.actor is null or a.requester_id is null or a.requester_id=r.actor)
 and (r.actor is null or a.details->>'verified_applicant' is null or a.details->>'verified_applicant'=r.actor::text)
$$;
create function liveschool_internal.onboarding_owner(ref uuid,actor_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(actor_id=liveschool_internal.onboarding_actor(ref)
 and exists(select from auth.users u where u.id=actor_id and u.email_confirmed_at is not null
 and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()))
 and (liveschool_internal.is_verified_teacher_applicant(actor_id) or liveschool_internal.messaging_active(actor_id)),false)
$$;

-- Roleless verified applicants cannot use the general messaging feed.
create function liveschool_internal.onboarding_notice(ref uuid,tag text) returns void
language plpgsql security definer set search_path='' as $$
declare recipient uuid:=liveschool_internal.onboarding_actor(ref);
begin
 if recipient is null or not liveschool_internal.onboarding_owner(ref,recipient) then return; end if;
 if liveschool_internal.messaging_active(recipient) then
  perform liveschool_internal.notify_event(recipient,'teacher_application',ref::text||':'||tag,ref);
 else
  insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
  values(recipient,'teacher_application',ref::text||':'||tag,ref) on conflict do nothing;
 end if;
end $$;

create function liveschool_internal.onboarding_signal() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='teacher_review_events' then
  if new.decision='approved' or (new.decision='information' and
   not liveschool_internal.messaging_active(liveschool_internal.onboarding_actor(new.application))) then
   perform liveschool_internal.onboarding_notice(new.application,'section:'||new.event_id);
  end if;
 elsif tg_table_name='teacher_intake_records' then
  if new.kind='review' then perform liveschool_internal.onboarding_notice(new.reference,'agreement'); end if;
 elsif old.teacher_user_id is null and new.teacher_user_id is not null then
  if exists(select from (select distinct on(item) item,action from liveschool_internal.evidence_events
    where application=new.id order by item,id desc) last_event where action<>'approved') then
   raise exception 'unresolved_document_review';
  end if;
  perform liveschool_internal.onboarding_notice(new.id,'activated');
 elsif old.status is distinct from new.status and new.requester_id is null and new.status in ('accepted','rejected') then
  perform liveschool_internal.onboarding_notice(new.id,new.status);
 end if;
 return new;
end $$;
create trigger onboarding_decision after insert on liveschool_internal.teacher_review_events
 for each row execute function liveschool_internal.onboarding_signal();
create trigger onboarding_terms after insert on public.teacher_intake_records
 for each row when(new.kind='review') execute function liveschool_internal.onboarding_signal();
create trigger onboarding_transition after update of status,teacher_user_id on public.teacher_applications
 for each row execute function liveschool_internal.onboarding_signal();

create function liveschool_internal.record_evidence(ref uuid,field text,previous bigint,op text,memo text,who uuid,upload jsonb)
returns bigint language plpgsql security definer set search_path='' as $$
declare last_event liveschool_internal.evidence_events%rowtype; result bigint; origin text:=case when field in ('cv','photo') then 'application' else 'identity' end;
begin
 perform 1 from public.teacher_applications where id=ref and status in ('pending','accepted') and teacher_user_id is null for update;
 if not found or not exists(select from public.teacher_intake_records where reference=ref and kind=origin
 and actor=liveschool_internal.onboarding_actor(ref) and length(files#>>array[field,'body'])>0) then raise exception 'missing_evidence'; end if;
 select * into last_event from liveschool_internal.evidence_events where application=ref and item=field order by id desc limit 1;
 if previous is distinct from coalesce(last_event.id,0) or op=last_event.action then raise exception 'stale_review'; end if;
 if op='submitted' then
  -- Count the latest upload in each slot, never charge retained versions to the applicant.
  if coalesce((upload->>'size')::int,0) + (select coalesce(sum(coalesce((current_file->>'size')::int,
     length(current_file->>'body')*3/4)),0) from (
    select coalesce((select e.attachment from liveschool_internal.evidence_events e
      where e.application=ref and e.item=f.key and e.action='submitted' order by e.id desc limit 1),f.value) current_file
    from public.teacher_intake_records r cross join lateral jsonb_each(r.files) f
    where r.reference=ref and r.kind=origin and f.key<>field) slots)>5242880 then raise exception 'oversized'; end if;
  if not liveschool_internal.onboarding_owner(ref,who) or coalesce(last_event.action,'') not in ('replace','rejected')
   or not coalesce(upload->>'ext' in ('pdf','jpg') and length(upload->>'body')>0,false) then raise insufficient_privilege; end if;
 elsif not liveschool_internal.people_admin() or who is distinct from auth.uid() or who=liveschool_internal.onboarding_actor(ref)
   or op not in ('approved','replace','rejected') or (op<>'approved' and memo !~ '[^[:space:]]') then raise insufficient_privilege;
 end if;
 insert into liveschool_internal.evidence_events(application,item,actor,action,reason,attachment)
 values(ref,field,who,op,memo,upload) returning id into result;
 if op<>'submitted' then perform liveschool_internal.onboarding_notice(ref,'file:'||result); end if;
 return result;
end $$;
create function public.review_teacher_file(ref uuid,field text,previous bigint,op text,memo text) returns bigint
language sql security definer set search_path='' as $$
 select liveschool_internal.record_evidence(ref,field,previous,op,memo,auth.uid(),null)
$$;
create function public.replace_teacher_file(ref uuid,field text,previous bigint,who uuid,upload jsonb) returns bigint
language sql security definer set search_path='' as $$
 select liveschool_internal.record_evidence(ref,field,previous,'submitted','',who,upload)
$$;
revoke all on function public.replace_teacher_file(uuid,text,bigint,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.replace_teacher_file(uuid,text,bigint,uuid,jsonb) to service_role;

create function public.open_teacher_file(ref uuid,field text,revision bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare origin text:=case when field in ('cv','photo') then 'application' else 'identity' end; doc jsonb;
begin
 if not (liveschool_internal.people_admin() or liveschool_internal.onboarding_owner(ref,auth.uid())) or
 field not in ('cv','photo','degree','card','training','experienceProof') then raise insufficient_privilege; end if;
 if revision=0 then
  select files->field into doc from public.teacher_intake_records where reference=ref and kind=origin
   and (liveschool_internal.people_admin() or actor=auth.uid());
 else
  select attachment into doc from liveschool_internal.evidence_events where application=ref and item=field and id=revision and action='submitted';
 end if;
 if doc is null then return null; end if;
 insert into public.teacher_intake_access(kind,reference,item,reviewer) values(origin,ref,field||':'||revision,auth.uid());
 return doc;
end $$;

create table liveschool_internal.onboarding_answers(
 request_id bigint primary key references liveschool_internal.teacher_review_events(event_id),
 actor uuid not null references auth.users(id), answer text not null check(length(answer) between 1 and 1500),
 answered_at timestamptz not null default clock_timestamp()
);
alter table liveschool_internal.onboarding_answers enable row level security;
revoke all on liveschool_internal.onboarding_answers from public,anon,authenticated,service_role;
create function public.answer_teacher_request(ref uuid,request_id bigint,answer text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.teacher_applications where id=ref and status in ('pending','accepted') and teacher_user_id is null for update;
 if not found or not liveschool_internal.onboarding_owner(ref,auth.uid()) or not exists(
  select from liveschool_internal.teacher_review_events e where e.application=ref and e.event_id=request_id
   and e.decision='information' and not exists(select from liveschool_internal.teacher_review_events newer
   where newer.application=ref and newer.step=e.step and newer.event_id>e.event_id)
 ) then raise insufficient_privilege; end if;
 insert into liveschool_internal.onboarding_answers(request_id,actor,answer)
 values(request_id,auth.uid(),trim(answer)) on conflict do nothing;
 return found;
end $$;
revoke all on function public.answer_teacher_request(uuid,bigint,text) from public,anon,authenticated,service_role;
grant execute on function public.answer_teacher_request(uuid,bigint,text) to authenticated;

create function public.teacher_onboarding_state(ref uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare admin_view boolean:=liveschool_internal.people_admin();
begin
 if not (admin_view or liveschool_internal.onboarding_owner(ref,auth.uid())) then raise insufficient_privilege; end if;
 return jsonb_build_object(
 'files',coalesce((select jsonb_object_agg(f.key,jsonb_build_object('name',f.value->>'name','ext',f.value->>'ext','size',coalesce((f.value->>'size')::integer,length(f.value->>'body')*3/4)))
 from public.teacher_intake_records r cross join lateral jsonb_each(r.files) f
 where r.reference=ref and r.kind in ('application','identity') and (admin_view or r.actor=auth.uid())
 and f.key in ('cv','photo','card','degree','experienceProof','training')),'{}'),
 'events',coalesce((select jsonb_agg(jsonb_build_object('id',id,'item',item,'action',action,'reason',reason,'date',recorded_at,
 'reviewer',case when admin_view then actor end,'name',attachment->>'name','ext',attachment->>'ext','size',coalesce((attachment->>'size')::integer,length(attachment->>'body')*3/4)) order by id desc)
 from liveschool_internal.evidence_events where application=ref),'[]'),
 'answers',coalesce((select jsonb_agg(jsonb_build_object('id',r.request_id,'answer',r.answer,'date',r.answered_at) order by r.request_id desc)
 from liveschool_internal.onboarding_answers r join liveschool_internal.teacher_review_events e on e.event_id=r.request_id where e.application=ref),'[]'),
 'steps',coalesce((select jsonb_agg(jsonb_build_object('step',step,'decision',decision,'date',recorded_at,'id',event_id,
 'request',case when decision='information' then note end))
 from (select distinct on(step) step,decision,recorded_at,event_id,note from liveschool_internal.teacher_review_events
 where application=ref order by step,event_id desc) s),'[]'),
 'notifications',coalesce((select jsonb_agg(jsonb_build_object('id',id,'key',split_part(event_key,':',2),'date',created_at,'unread',read_at is null) order by created_at desc)
 from public.in_app_notifications where recipient_id=auth.uid() and source_id=ref and event_type='teacher_application'),'[]'));
end $$;

revoke all on function liveschool_internal.onboarding_actor(uuid),liveschool_internal.onboarding_owner(uuid,uuid),
 liveschool_internal.onboarding_notice(uuid,text),liveschool_internal.onboarding_signal(),
 liveschool_internal.record_evidence(uuid,text,bigint,text,text,uuid,jsonb)
 from public,anon,authenticated,service_role;
revoke all on function public.teacher_application_queue(text,text,text,text,text),public.review_teacher_file(uuid,text,bigint,text,text),
 public.open_teacher_file(uuid,text,bigint),public.teacher_onboarding_state(uuid) from public,anon,authenticated,service_role;
grant execute on function public.teacher_application_queue(text,text,text,text,text),public.review_teacher_file(uuid,text,bigint,text,text),
 public.open_teacher_file(uuid,text,bigint),public.teacher_onboarding_state(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
