begin;
set local lock_timeout='3s';
set local statement_timeout='25s';

-- Pre-existing reviews remain historical decisions. New approvals bind a single
-- read snapshot to the existing event stream, without copying any attachments.
alter table liveschool_internal.teacher_review_events add column submitted_revision text;
create function liveschool_internal.stage_revision(r uuid) returns text
language sql stable security definer set search_path='' as $$
 select encode(sha256(convert_to(jsonb_build_array(a.id,a.xmin::text,a.ctid::text,
  (select jsonb_agg(array[kind,xmin::text,ctid::text] order by kind) from public.teacher_intake_records where reference=r and kind in ('application','review','identity')),
  (select max(id) from liveschool_internal.teacher_corrections where ref=r and not profile),
  (select max(id) from liveschool_internal.evidence_events where application=r),
  (select max(event_id) from liveschool_internal.teacher_review_events where application=r),
  (select count(*) from liveschool_internal.onboarding_answers x join liveschool_internal.teacher_review_events e on x.request_id=e.event_id where e.application=r)
 )::text,'UTF8')),'hex') from public.teacher_applications a where a.id=r
$$;

create function liveschool_internal.stage_for(k text) returns integer
language sql immutable set search_path='' as $$
 select case when k in ('fullName','phone','personal','country','governorate','city','birth','location','official','photo','card') then 1
 when k in ('specialty','grades','subject') then 3 else 2 end
$$;

create function liveschool_internal.valid_stages(r uuid) returns integer[]
language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(step::integer order by step),'{}') from (
  select distinct on(step) step,decision,submitted_revision from liveschool_internal.teacher_review_events
   where application=r and step>0 order by step,event_id desc
 ) e where decision='approved' and (submitted_revision is not null or exists(
 select from public.teacher_applications a where a.id=r and (a.teacher_user_id is not null or
 not exists(select from public.teacher_intake_records where reference=r and kind='application'))))
$$;

-- Lightweight projection for rosters. Never materialize file bodies or private intake metadata.
create function public.teacher_stage_counts(refs uuid[]) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(a.id::text,cardinality(liveschool_internal.valid_stages(a.id))),'{}')
 from public.teacher_applications a where a.id=any(refs) and a.teacher_user_id is not null
 and (liveschool_internal.people_admin() or (auth.uid()=a.teacher_user_id and liveschool_internal.messaging_active(auth.uid(),array['teacher'])))
$$;
revoke all on function public.teacher_stage_counts(uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.teacher_stage_counts(uuid[]) to authenticated;

create function public.teacher_stage_state(ref uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare info jsonb:=public.teacher_onboarding_state(ref); scope jsonb;
begin
 if auth.uid() is null then raise insufficient_privilege; end if;
 info:=info||jsonb_build_object('approved',liveschool_internal.valid_stages(ref),
 'activated',exists(select from public.teacher_applications where id=ref and teacher_user_id is not null));
 if liveschool_internal.people_admin() then
  if liveschool_internal.correction_source(ref,false) is not null then scope:=public.teacher_correction_state(ref,false); end if;
  info:=info||jsonb_build_object('revision',liveschool_internal.stage_revision(ref),'scope',scope,
   'records',(select jsonb_agg(jsonb_build_object('reference',reference,'actor',actor,'kind',kind,'details',details,'created_at',created_at))
    from public.teacher_intake_records where reference=ref and kind in ('application','identity','review','verified')),
   'application',(select jsonb_build_object('id',id,'status',status,'subject_id',subject_id,'teacher_user_id',teacher_user_id,
    'requester_id',requester_id,'details',details) from public.teacher_applications where id=ref));
 end if;
 return info;
end $$;

-- Reopen only the affected decision and any dependent final sign-off.
create function liveschool_internal.reopen_teacher_stage() returns trigger
language plpgsql security definer set search_path='' as $$
declare r uuid; s integer; who uuid;
begin
 if tg_table_name='teacher_corrections' then
  r:=new.ref; s:=liveschool_internal.stage_for(new.target); who:=new.actor;
 elsif tg_table_name='evidence_events' then
  r:=new.application; s:=liveschool_internal.stage_for(new.item); who:=new.actor;
 else
  r:=new.application; s:=5; who:=new.reviewer;
 end if;
 insert into liveschool_internal.teacher_review_events(application,reviewer,step,decision,note)
 select r,who,n,'reviewing','إعادة المراجعة بعد طلب تعديل' from unnest(liveschool_internal.valid_stages(r)) n where n in (s,5);
 return new;
end $$;
create trigger reopen_target_stage after insert on liveschool_internal.teacher_corrections
 for each row when(not new.profile and new.decision in ('changes','rejected')) execute function liveschool_internal.reopen_teacher_stage();
create trigger reopen_document_stage after insert on liveschool_internal.evidence_events
 for each row when(new.action in ('replace','rejected')) execute function liveschool_internal.reopen_teacher_stage();
create trigger reopen_final_stage after insert on liveschool_internal.teacher_review_events
 for each row when(new.step between 1 and 4 and new.decision<>'approved') execute function liveschool_internal.reopen_teacher_stage();

create function liveschool_internal.guard_stage_review() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='teacher_review_events' then
  if new.submitted_revision is null
   then raise exception 'versioned_stage_required'; end if;
 elsif exists(select from public.teacher_intake_records where reference=new.id and kind='application')
  and cardinality(liveschool_internal.valid_stages(new.id))<>5 then raise exception 'stages_required';
 end if;
 return new;
end $$;
create trigger require_stage_version before insert on liveschool_internal.teacher_review_events
 for each row when(new.decision='approved') execute function liveschool_internal.guard_stage_review();
create trigger require_teacher_stages before update of teacher_user_id on public.teacher_applications
 for each row when(old.teacher_user_id is null and new.teacher_user_id is not null) execute function liveschool_internal.guard_stage_review();

create function public.approve_teacher_stage(r uuid,s integer,revision text,memo text) returns bigint
language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); owner_id uuid; a public.teacher_applications%rowtype; vals jsonb;
 item_row record; done integer[]; entry bigint; evidence jsonb; agreement boolean;
begin
 if who is null or not liveschool_internal.people_admin() then raise insufficient_privilege; end if;
 select * into a from public.teacher_applications where id=r for update;
 owner_id:=liveschool_internal.onboarding_actor(r);
 if not found or owner_id is null or who=owner_id or a.status<>'accepted' or a.teacher_user_id is not null
  or s is null or s not between 1 and 5 or length(memo)>1500 then raise exception 'ineligible'; end if;
 perform 1 from public.teacher_intake_records where reference=r and kind in ('application','identity','review') for share;
 if liveschool_internal.stage_revision(r) is distinct from revision then raise exception 'stale_review'; end if;
 done:=liveschool_internal.valid_stages(r);
 if exists(select from liveschool_internal.teacher_review_events ev where ev.application=r and ev.step=s and ev.decision='information'
    and ev.event_id=(select max(event_id) from liveschool_internal.teacher_review_events where application=r and step=s)
    and not exists(select from liveschool_internal.onboarding_answers ans where ans.request_id=ev.event_id))
   then raise exception 'answer_required'; end if;
 if s=any(done) then raise exception 'duplicate_approval'; end if;
 if s=5 and not done @> array[1,2,3,4] then raise exception 'stages_required'; end if;
 select i.files,coalesce(length(trim(t.details->>'agreement'))>0 and (i.details->>'acceptedVersion')::timestamptz=t.created_at,false)
 into evidence,agreement from public.teacher_intake_records i
 join public.teacher_intake_records t on t.reference=i.reference and t.kind='review'
 join public.teacher_intake_records f on f.reference=i.reference and f.kind='application' and f.actor=owner_id
 where i.reference=r and i.kind='identity' and i.actor=owner_id;
 if (s in (1,3,5) and coalesce(length(evidence#>>'{card,body}'),0)=0) or
    (s in (2,3,5) and coalesce(length(evidence#>>'{degree,body}'),0)=0) then raise exception 'missing_evidence'; end if;
 if s>=4 and agreement is not true then raise exception 'agreement_pending'; end if;
 if exists(select from liveschool_internal.open_corrections(r,false) where liveschool_internal.stage_for(target)=s and decision<>'resubmitted')
  or exists(select from (select distinct on(item) action from liveschool_internal.evidence_events
    where application=r and liveschool_internal.stage_for(item)=s order by item,id desc) f where action in ('replace','rejected'))
  then raise exception 'unresolved_teacher_correction'; end if;
 -- Delegate application of proposals to the existing whitelist, conflict and taxonomy checks.
 perform set_config('liveschool.stage_batch',r::text,true);
 for item_row in select * from liveschool_internal.open_corrections(r,false) where liveschool_internal.stage_for(target)=s loop
  perform liveschool_internal.review_target(r,false,item_row.target,item_row.id,'approved','','',null,who);
 end loop;
 vals:=liveschool_internal.correction_source(r,false)->'values';
 if s in (1,5) and not coalesce(length(trim(vals->>'fullName'))>=2 and vals->>'phone'~'^[0-9]{8,12}$'
   and cardinality(regexp_split_to_array(trim(vals->>'official'),'\s+'))>=4 and vals->>'official' not like '%@%'
   and length(trim(vals->>'governorate'))>0 and length(trim(vals->>'country'))>0 and length(trim(vals->>'city'))>0
   and (vals->>'birth')::date<current_date,false) then raise exception 'missing_personal'; end if;
 if s in (2,5) and not coalesce(length(trim(vals->>'qualification'))>=2 and vals->>'experience'~'^[0-9]{1,2}$'
   and (vals->>'experience')::int<=70 and length(trim(vals->>'bio'))>=20 and length(trim(vals->>'approach'))>=10,false)
  then raise exception 'missing_academic'; end if;
 if s in (3,5) and not exists(select from public.subjects sub cross join lateral jsonb_array_elements_text(vals->'grades') g
  where sub.id=vals->>'subject' and sub.active and (exists(select from public.grade_subjects l where l.subject_id=sub.id and
   l.grade_id=g and l.academic_year=2026 and l.branch<>'review') or sub.category='custom' and not exists(
   select from public.grade_subjects l where l.subject_id=sub.id and l.academic_year=2026))) then raise exception 'missing_specialty'; end if;
 for item_row in select f.key,ev.id,ev.action from public.teacher_intake_records t cross join lateral jsonb_each(t.files) f
  left join lateral (select id,action from liveschool_internal.evidence_events where application=r and item=f.key order by id desc limit 1) ev on true
  where t.reference=r and t.kind in ('identity','application') and t.actor=owner_id and f.key in ('photo','card','degree','cv','experienceProof','training')
  and liveschool_internal.stage_for(f.key)=s and ev.action is distinct from 'approved' loop
  perform liveschool_internal.record_evidence(r,item_row.key,coalesce(item_row.id,0),'approved','',who,null);
 end loop;
 perform set_config('liveschool.stage_batch','',true);
 insert into liveschool_internal.teacher_review_events(application,reviewer,step,decision,note,submitted_revision)
 values(r,who,s,'approved',trim(coalesce(memo,'')),revision) returning event_id into entry;
 return entry;
end $$;

-- One stage notification replaces the per-item receipts only inside this transaction.
create or replace function liveschool_internal.onboarding_notice(ref uuid,tag text) returns void
language plpgsql security definer set search_path='' as $$
declare recipient uuid:=liveschool_internal.onboarding_actor(ref);
begin
 if current_setting('liveschool.stage_batch',true)=ref::text and split_part(tag,':',1) in ('file','target') then return; end if;
 if recipient is null or not liveschool_internal.onboarding_owner(ref,recipient) then return; end if;
 if liveschool_internal.messaging_active(recipient) then
  perform liveschool_internal.notify_event(recipient,'teacher_application',ref::text||':'||tag,ref);
 else
  insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
  values(recipient,'teacher_application',ref::text||':'||tag,ref) on conflict do nothing;
 end if;
end $$;

create function public.request_teacher_changes(r uuid,s integer,revision text,targets text[],memo text) returns boolean
language plpgsql security definer set search_path='' as $$
declare k text; v bigint; src jsonb; keys text[];
begin
 if auth.uid() is null or not liveschool_internal.people_admin() then raise insufficient_privilege; end if;
 perform 1 from public.teacher_applications where id=r for update;
 if not found or revision is distinct from liveschool_internal.stage_revision(r) then raise exception 'stale_review'; end if;
 if s is null or s not between 1 and 3 or coalesce(cardinality(targets),0) not between 1 and 32 or
  memo is null or length(memo)>500 or memo !~ '[^[:space:]]' then raise invalid_parameter_value; end if;
 src:=liveschool_internal.correction_source(r,false);
 foreach k in array targets loop
  if liveschool_internal.stage_for(k)<>s then raise invalid_parameter_value; end if;
  if k in ('cv','photo','card','degree','training','experienceProof') then
   select max(id) into v from liveschool_internal.evidence_events where application=r and item=k;
   perform public.review_teacher_file(r,k,coalesce(v,0),'replace',memo);
  else
   keys:=case when (src->'values')?k then array[k] else array(select jsonb_array_elements_text(src->'groups'->k)) end;
   select max(id) into v from liveschool_internal.teacher_corrections where ref=r and not profile and fields && keys;
   perform public.review_teacher_target(r,false,k,coalesce(v,0),'changes',memo,'');
  end if;
 end loop;
 return true;
end $$;

create function public.resubmit_teacher_changes(r uuid,p boolean,items jsonb,caller uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare x jsonb;
begin
 if coalesce(jsonb_array_length(items),0) not between 1 and 32 then raise invalid_parameter_value; end if;
 for x in select value from jsonb_array_elements(items) loop
  perform public.resubmit_teacher_target(r,p,x->>'k',(x->>'v')::bigint,x->'proposal',caller);
 end loop;
 return true;
end $$;
revoke all on function liveschool_internal.stage_revision(uuid),liveschool_internal.stage_for(text),
 liveschool_internal.valid_stages(uuid),liveschool_internal.reopen_teacher_stage(),liveschool_internal.guard_stage_review(),
 public.approve_teacher_stage(uuid,integer,text,text),public.teacher_stage_state(uuid),
 public.request_teacher_changes(uuid,integer,text,text[],text),public.resubmit_teacher_changes(uuid,boolean,jsonb,uuid)
 from public,anon,authenticated,service_role;
grant execute on function public.approve_teacher_stage(uuid,integer,text,text),public.teacher_stage_state(uuid),
 public.request_teacher_changes(uuid,integer,text,text[],text) to authenticated;
grant execute on function public.resubmit_teacher_changes(uuid,boolean,jsonb,uuid) to service_role;
notify pgrst,'reload schema';
commit;
