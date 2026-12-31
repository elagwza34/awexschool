begin;
set local lock_timeout='3s';
set local statement_timeout='25s';

-- Private append-only extension to the application and profile change queues.
create table liveschool_internal.teacher_corrections(
 id bigint generated always as identity primary key,
 ref uuid not null, profile boolean not null, target text not null,
 fields text[] not null, actor uuid not null references auth.users(id),
 decision text not null check(decision in ('changes','rejected','resubmitted','approved')),
 reason text not null check(length(reason)<=1000), extra text not null check(length(extra)<=500),
 prior jsonb not null, proposed jsonb, recorded_at timestamptz not null default clock_timestamp(),
 check(decision not in ('changes','rejected') or reason ~ '[^[:space:]]')
);
create index teacher_correction_history on liveschool_internal.teacher_corrections(ref,profile,target,id desc);
alter table liveschool_internal.teacher_corrections enable row level security;
revoke all on liveschool_internal.teacher_corrections from public,anon,authenticated,service_role;

create function liveschool_internal.open_corrections(r uuid,p boolean)
returns setof liveschool_internal.teacher_corrections language sql stable security definer set search_path='' as $$
 select x.* from (select distinct on(target) * from liveschool_internal.teacher_corrections
 where ref=r and profile=p order by target,id desc) x where x.decision<>'approved'
$$;

create function liveschool_internal.correction_source(r uuid,p boolean) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare who uuid; vals jsonb; closed boolean; scopes jsonb; extras jsonb; identity_name text;
begin
 if p then
  select teacher_id,reviewed_at is not null,jsonb_build_object('displayName',educational_name,'experience',years,
    'phone',phone,'qualification',qualification,'bio',bio,'approach',teaching_method)
   into who,closed,vals from public.teacher_profile_changes where id=r;
  scopes:='{"personal":["displayName","phone"],"academic":["qualification","experience"],"teaching":["bio","approach"]}';
 else
  select liveschool_internal.onboarding_actor(r),a.teacher_user_id is not null or a.status not in ('pending','accepted'),
   jsonb_build_object('fullName',a.full_name,'phone',a.details->>'phone','governorate',a.details->>'governorate',
   'experience',a.details->'experience','qualification',a.details->>'qualification','bio',a.details->>'bio',
   'approach',a.details->>'approach','subject',a.subject_id,'grades',a.details->'grades')
   into who,closed,vals from public.teacher_applications a where a.id=r;
  scopes:='{"personal":["fullName","phone"],"academic":["qualification","experience"],"teaching":["bio","approach"],"specialty":["subject","grades"]}';
  select jsonb_build_object('country',details->>'country','city',details->>'city','birth',details->>'birth',
   'university',details->>'university','college',details->>'college','department',details->>'department')
   into extras from public.teacher_intake_records where kind='application' and actor=who and reference=r;
  if extras is not null then
   vals:=vals||extras;
   scopes:=scopes||'{"location":["country","governorate","city"],"education":["university","college","department"]}'::jsonb;
  end if;
  select details->>'name' into identity_name from public.teacher_intake_records where kind='identity' and actor=who and reference=r;
  if identity_name is not null then vals:=vals||jsonb_build_object('official',identity_name); end if;
 end if;
 if who is null or vals is null then return null; end if;
 return jsonb_build_object('owner',who,'closed',closed,'values',vals,'groups',scopes);
end $$;

create function public.teacher_correction_state(r uuid,p boolean) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare src jsonb:=liveschool_internal.correction_source(r,p); admin_view boolean:=liveschool_internal.people_admin();
begin
 if src is null or auth.uid() is null or not (admin_view or (auth.uid()=(src->>'owner')::uuid and
   case when p then liveschool_internal.messaging_active(auth.uid(),array['teacher'])
    else liveschool_internal.onboarding_owner(r,auth.uid()) end)) then raise insufficient_privilege; end if;
 return (src-'owner')||jsonb_build_object('history',coalesce((select jsonb_agg(
  case when admin_view then to_jsonb(t) else to_jsonb(t)-'actor' end order by id desc)
  from liveschool_internal.teacher_corrections t where t.ref=r and t.profile=p),'[]'),
  'noticeTargets',coalesce((select jsonb_object_agg(n.id::text,case
    when split_part(n.event_key,':',2)='file' then (select e.item from liveschool_internal.evidence_events e
      where e.application=r and e.id::text=split_part(n.event_key,':',3))
    else split_part(n.event_key,':',3) end) from public.in_app_notifications n
    where n.recipient_id=auth.uid() and n.source_id=r and n.event_type='teacher_application'
    and split_part(n.event_key,':',2) in ('target','file','profile')),'{}'));
end $$;

create function liveschool_internal.correction_queue_notice(r uuid,tag text)
returns void language sql security definer set search_path='' as $$
 select liveschool_internal.notify_event(u.id,'teacher_application',r::text||':'||tag,r)
 from auth.users u where u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 and not coalesce(u.raw_app_meta_data?'qa_run',false) and liveschool_internal.messaging_active(u.id,array['admin'])
$$;

create function liveschool_internal.guard_correction() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='teacher_review_events' then
  if exists(select from liveschool_internal.open_corrections(new.application,false)) or exists(
    select from (select distinct on(item) action from liveschool_internal.evidence_events where application=new.application order by item,id desc) e
    where action<>'approved') then raise exception 'unresolved_teacher_correction'; end if;
  return new;
 end if;
 if exists(select from liveschool_internal.open_corrections(new.id,tg_table_name='teacher_profile_changes')) then
  raise exception 'unresolved_teacher_correction';
 end if;
 return new;
end $$;
create trigger guard_final_review_target before insert on liveschool_internal.teacher_review_events
 for each row when(new.step=5 and new.decision='approved') execute function liveschool_internal.guard_correction();
create trigger guard_teacher_application_correction before update of teacher_user_id on public.teacher_applications
 for each row when(old.teacher_user_id is null and new.teacher_user_id is not null)
 execute function liveschool_internal.guard_correction();
create trigger guard_teacher_profile_correction before update of approved,reviewed_at on public.teacher_profile_changes
 for each row when(new.approved is true and new.reviewed_at is not null and old.reviewed_at is null)
 execute function liveschool_internal.guard_correction();

create function liveschool_internal.correction_document() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.action='submitted' then
  perform liveschool_internal.correction_queue_notice(new.application,'target:'||new.item||':doc:'||new.id);
 elsif new.action='approved' and (select action from liveschool_internal.evidence_events
   where application=new.application and item=new.item and id<>new.id order by id desc limit 1) in ('replace','rejected') then
  raise exception 'replacement_required';
 end if;
 return new;
end $$;
create trigger correction_document_review after insert on liveschool_internal.evidence_events
 for each row execute function liveschool_internal.correction_document();

-- Only the server can carry a validated applicant payload. Administrative writes always use auth.uid().
create function liveschool_internal.review_target(r uuid,p boolean,k text,v bigint,op text,memo text,more text,
 proposal jsonb,caller uuid) returns bigint language plpgsql security definer set search_path='' as $$
declare src jsonb; vals jsonb; keys text[]; current_values jsonb; prior_event liveschool_internal.teacher_corrections%rowtype;
 last_id bigint; owner_id uuid; entry bigint; field text; value text; change jsonb; tag text; subject_key text; grade_list jsonb;
begin
 if p is null or k is null or op is null or caller is null then raise insufficient_privilege; end if;
 if p then perform 1 from public.teacher_profile_changes where id=r for update;
 else perform 1 from public.teacher_applications where id=r for update; end if;
 src:=liveschool_internal.correction_source(r,p);
 if src is null or (src->>'closed')::boolean then raise exception 'closed'; end if;
 owner_id:=(src->>'owner')::uuid;
 if op='resubmitted' then
  if caller<>owner_id or not coalesce(case when p then liveschool_internal.messaging_active(caller,array['teacher'])
    else liveschool_internal.onboarding_owner(r,caller) end,false) then raise insufficient_privilege; end if;
 elsif op not in ('changes','approved','rejected') or caller is distinct from auth.uid() or owner_id=caller
    or not liveschool_internal.people_admin() then raise insufficient_privilege;
 end if;
 vals:=src->'values';
 if vals?k then keys:=array[k];
 elsif (src->'groups')?k then keys:=array(select jsonb_array_elements_text(src->'groups'->k));
 else raise exception 'unknown_target'; end if;
 select max(id) into last_id from liveschool_internal.teacher_corrections where ref=r and profile=p and fields && keys;
 if coalesce(last_id,0) is distinct from v then raise exception 'stale_correction'; end if;
 if exists(select from liveschool_internal.open_corrections(r,p) t where t.target<>k and t.fields && keys) then
  raise exception 'overlapping_correction'; end if;
 select * into prior_event from liveschool_internal.teacher_corrections where ref=r and profile=p and target=k order by id desc limit 1;
 select jsonb_object_agg(f,vals->f) into current_values from unnest(keys) f;
 if prior_event.decision in ('changes','rejected','resubmitted') and prior_event.prior is distinct from current_values then
  raise exception 'source_changed'; end if;
 if op='resubmitted' then
  if coalesce(prior_event.decision,'') not in ('changes','rejected') or jsonb_typeof(proposal) is distinct from 'object'
    or (proposal-keys)<>'{}' or not proposal?&keys or proposal=current_values then raise exception 'invalid_submission'; end if;
  foreach field in array keys loop
   value:=proposal->>field;
   if cardinality(keys)>1 and proposal->field=vals->field and coalesce(value,'')='' and
     (field in ('university','college','department') or p and field in ('displayName','experience','approach')) then continue; end if;
   if field='grades' then
    if jsonb_typeof(proposal->field) is distinct from 'array' or jsonb_array_length(proposal->field) not between 1 and 20
      or exists(select from jsonb_array_elements(proposal->field) g where jsonb_typeof(g)<>'string') then raise invalid_parameter_value; end if;
   elsif value is null or value<>btrim(value) or (case
    when field='experience' then jsonb_typeof(proposal->field)<>'number' or value!~'^[0-9]{1,5}$' or value::int>case when p then 32767 else 70 end
    when jsonb_typeof(proposal->field)<>'string' then true
    when field='phone' then value!~case when p then '^[+]?[0-9]{8,15}$' else '^[0-9]{8,12}$' end
    when field='displayName' then length(value) not between 2 and 100 or value ~ '[\r\n]'
    when field in ('qualification','fullName') then length(value) not between 2 and 160
    when field='official' then length(value)>160 or value like '%@%' or cardinality(regexp_split_to_array(value,'\s+'))<4
    when field='bio' then length(value) not between 20 and 1500
    when field='approach' then length(value) not between (case when p then 1 else 10 end) and (case when p then 1200 else 1000 end)
    when field='birth' then value!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or value::date>=(now() at time zone 'Africa/Cairo')::date or
      value::date<=((now() at time zone 'Africa/Cairo')::date-interval '41 years')::date
    when field in ('governorate','city') then length(value) not between 2 and 80
    when field='subject' then length(value) not between 1 and 160
    else length(value) not between 1 and 120 end) then raise invalid_parameter_value;
   end if;
  end loop;
  change:=proposal;
 elsif op='approved' then
  if prior_event.decision in ('changes','rejected') or (prior_event.decision='approved' and prior_event.id=last_id)
   then raise exception 'submission_required'; end if;
  change:=case when prior_event.decision='resubmitted' then prior_event.proposed else current_values end;
  if exists(select from jsonb_each_text(change) f where coalesce(trim(f.value),'') in ('','[]')
   and (cardinality(keys)=1 or not (f.key in ('university','college','department') or p and f.key in ('displayName','experience','approach')))) then raise exception 'missing_value'; end if;
 else
  if prior_event.decision in ('changes','rejected') or memo !~ '[^[:space:]]' then raise exception 'reason_or_submission_required'; end if;
 end if;
 if change is not null and keys && array['subject','grades'] then
  subject_key:=coalesce(change->>'subject',vals->>'subject');
  grade_list:=coalesce(change->'grades',vals->'grades');
  if not exists(select from public.subjects s where s.id=subject_key and s.active and
    (s.category='custom' and not exists(select from public.grade_subjects where subject_id=s.id and academic_year=2026)
     or not exists(select from jsonb_array_elements_text(grade_list) g where not exists(
       select from public.grade_subjects l where l.subject_id=s.id and l.grade_id=g and l.academic_year=2026 and l.branch<>'review'))))
   or exists(select from jsonb_array_elements_text(grade_list) g where not exists(select from public.grades where id=g))
   then raise exception 'grade_scope_changed'; end if;
 end if;
 if op='approved' and prior_event.decision='resubmitted' then
  if p then
   -- Only the unpublished proposal changes. review_teacher_profile still owns publication.
   update public.teacher_profile_changes set educational_name=coalesce(change->>'displayName',educational_name),
    years=coalesce((change->>'experience')::smallint,years),qualification=coalesce(change->>'qualification',qualification),
    teaching_method=coalesce(change->>'approach',teaching_method),phone=coalesce(change->>'phone',phone),bio=coalesce(change->>'bio',bio)
    where id=r and reviewed_at is null;
  else
   update public.teacher_applications set full_name=coalesce(change->>'fullName',full_name),
    subject_id=coalesce(change->>'subject',subject_id),
    details=details||(change-array['fullName','subject','country','city','birth','official','university','college','department'])
    where id=r and teacher_user_id is null;
   if keys && array['country','city','birth','university','college','department'] then
    update public.teacher_intake_records set details=details||(change-array['governorate'])
     where kind='application' and reference=r and actor=owner_id;
   elsif keys && array['official'] then
    update public.teacher_intake_records set details=jsonb_set(details,'{name}',change->'official')
     where kind='identity' and reference=r and actor=owner_id;
   end if;
  end if;
 end if;
 insert into liveschool_internal.teacher_corrections(ref,profile,target,fields,actor,decision,reason,extra,prior,proposed)
 values(r,p,k,keys,caller,op,trim(memo),trim(more),current_values,change) returning id into entry;
 tag:=(case when p then 'profile:' else 'target:' end)||k||':'||entry;
 if op='resubmitted' then perform liveschool_internal.correction_queue_notice(r,tag);
 elsif p then perform liveschool_internal.notify_event(owner_id,'teacher_application',r::text||':'||tag,r);
 else perform liveschool_internal.onboarding_notice(r,tag); end if;
 return entry;
end $$;
create function public.review_teacher_target(r uuid,p boolean,k text,v bigint,op text,memo text,more text)
returns bigint language plpgsql security definer set search_path='' as $$
begin
 if op='resubmitted' or not liveschool_internal.people_admin() then raise insufficient_privilege; end if;
 return liveschool_internal.review_target(r,p,k,v,op,memo,more,null,auth.uid());
end $$;
create function public.resubmit_teacher_target(r uuid,p boolean,k text,v bigint,proposal jsonb,caller uuid)
returns bigint language sql security definer set search_path='' as $$
 select liveschool_internal.review_target(r,p,k,v,'resubmitted','','',proposal,caller)
$$;
revoke all on function liveschool_internal.open_corrections(uuid,boolean),liveschool_internal.correction_source(uuid,boolean),
 liveschool_internal.correction_queue_notice(uuid,text),liveschool_internal.guard_correction(),liveschool_internal.correction_document(),
 liveschool_internal.review_target(uuid,boolean,text,bigint,text,text,text,jsonb,uuid),
 public.teacher_correction_state(uuid,boolean),public.review_teacher_target(uuid,boolean,text,bigint,text,text,text),
 public.resubmit_teacher_target(uuid,boolean,text,bigint,jsonb,uuid) from public,anon,authenticated,service_role;
grant execute on function public.teacher_correction_state(uuid,boolean),public.review_teacher_target(uuid,boolean,text,bigint,text,text,text) to authenticated;
grant execute on function public.resubmit_teacher_target(uuid,boolean,text,bigint,jsonb,uuid) to service_role;
notify pgrst,'reload schema';
commit;
