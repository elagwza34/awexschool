begin;
set local lock_timeout='3s';
set local statement_timeout='20s';

-- Append-only annotations. The original application status and verification RPCs remain authoritative.
create table liveschool_internal.teacher_review_events (
  event_id bigint generated always as identity primary key,
  application uuid not null,
  reviewer uuid not null,
  step smallint not null,
  decision text not null,
  note text not null check (length(note)<=1500),
  recorded_at timestamptz not null default clock_timestamp(),
  check ((step between 1 and 5 and decision in ('reviewing','approved','information'))
      or (step=0 and decision in ('accepted','rejected'))),
  check (decision not in ('rejected','information') or length(btrim(note))>0)
);
create index teacher_review_history on liveschool_internal.teacher_review_events(application,step,event_id desc);
alter table liveschool_internal.teacher_review_events enable row level security;
revoke all on liveschool_internal.teacher_review_events from public,anon,authenticated,service_role;

create function liveschool_internal.people_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from auth.users u where u.id=auth.uid() and u.deleted_at is null
   and (u.banned_until is null or u.banned_until<=now()) and not coalesce(u.raw_app_meta_data?'qa_run',false)
   and liveschool_internal.messaging_active(u.id,array['admin']));
$$;
revoke all on function liveschool_internal.people_admin() from public,anon,authenticated,service_role;

create function public.admin_people_rows(p_tab text,p_query text default '',p_filter text default '',p_stage text default '',p_subject text default '')
returns table(id uuid,name text,email text,phone text,roles text,state text,registered timestamptz,verified boolean,
 last_seen timestamptz,subject text,stages text,profile text)
language plpgsql stable security definer set search_path='' as $$
declare term text:=lower(left(trim(coalesce(p_query,'')),120));
begin
 if not liveschool_internal.people_admin() then raise insufficient_privilege; end if;
 if p_tab not in ('applications','reviews','teacher','student','parent','admin','archived') or p_tab is null then raise invalid_parameter_value; end if;
 return query
 with directory as (
  select a.id ref,a.full_name label,a.email mail,a.details->>'phone' tel,'teacher' kind,a.status status_code,
   a.created_at added,a.email_verified_at is not null confirmed,null::timestamptz activity,a.subject_id sid,
   a.details->'grades' grades,null::text completeness,a.teacher_user_id linked,a.full_name alternate
  from public.teacher_applications a where p_tab='applications' and
   (p_filter in ('','all') or a.status=p_filter or
    (p_filter='pending' and a.status='accepted' and a.teacher_user_id is null and exists
     (select from public.teacher_intake_records i where i.reference=a.id and i.kind='identity')))
  union all
  select c.id,coalesce(t.full_name,p.display_name),u.email::text,c.phone,'teacher','pending',c.created_at,
   u.email_confirmed_at is not null,u.last_sign_in_at,t.subject_id,t.onboarding_details->'grades',null::text,
   null::uuid,concat_ws(' ',c.educational_name,c.teacher_id)
  from public.teacher_profile_changes c join public.profiles p on p.user_id=c.teacher_id
   join auth.users u on u.id=c.teacher_id left join public.teacher_profiles t on t.user_id=c.teacher_id
  where p_tab='reviews' and c.reviewed_at is null and not coalesce(u.raw_app_meta_data?'qa_run',false)
  union all
  select p.user_id,coalesce(t.full_name,p.display_name),u.email::text,
   coalesce(nullif(t.onboarding_details->>'phone',''),u.phone::text),
   (select string_agg(r.role_code,',' order by r.role_code) from public.account_roles r where r.user_id=p.user_id),
   p.status,p.created_at,u.email_confirmed_at is not null,u.last_sign_in_at,t.subject_id,t.onboarding_details->'grades',
   case when p_tab='teacher' then case when t.user_id is null then 'missing' else 'complete' end end,
   null::uuid,p.display_name
  from public.profiles p join auth.users u on u.id=p.user_id
  left join public.teacher_profiles t on t.user_id=p.user_id and p_tab='teacher'
  where p_tab not in ('applications','reviews') and not coalesce(u.raw_app_meta_data?'qa_run',false)
   and ((p_tab='archived' and p.status='disabled') or (p_tab<>'archived' and (p_tab='teacher' or p.status<>'disabled')
     and exists(select from public.account_roles r where r.user_id=p.user_id and r.role_code=p_tab)))
 )
 select d.ref,d.label,d.mail,d.tel,d.kind,d.status_code,d.added,d.confirmed,d.activity,s.name,
   (select string_agg(distinct st.name,'، ' order by st.name) from public.grades g join public.stages st on st.id=g.stage_id
    where d.grades ? g.id),d.completeness
 from directory d left join public.subjects s on s.id=d.sid
 where (term='' or strpos(lower(concat_ws(' ',d.label,d.alternate,d.mail,d.tel,d.ref,s.name)),term)>0)
   and (p_subject='' or d.sid=p_subject)
   and (p_stage='' or exists(select from public.grades g where g.stage_id=p_stage and d.grades ? g.id));
end $$;

create function public.admin_review_history(p_ids uuid[])
returns table(event_id bigint,application uuid,reviewer uuid,reviewer_name text,step smallint,decision text,note text,recorded_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not liveschool_internal.people_admin() then raise insufficient_privilege; end if;
 if cardinality(p_ids)>100 then raise invalid_parameter_value; end if;
 return query select e.event_id,e.application,e.reviewer,p.display_name,e.step,e.decision,e.note,e.recorded_at
 from liveschool_internal.teacher_review_events e left join public.profiles p on p.user_id=e.reviewer
 where e.application=any(p_ids) order by e.event_id desc;
end $$;

create function public.save_teacher_review(p_application uuid,p_step integer,p_decision text,p_note text,p_previous bigint)
returns bigint language plpgsql security definer set search_path='' as $$
declare app public.teacher_applications%rowtype; prior liveschool_internal.teacher_review_events%rowtype;
 new_id bigint; recipient uuid; memo text:=trim(coalesce(p_note,''));
begin
 if not liveschool_internal.people_admin() then raise insufficient_privilege; end if;
 select * into app from public.teacher_applications where id=p_application for update;
 if not found or app.status not in ('accepted','pending') or app.teacher_user_id is not null then raise exception 'closed'; end if;
 if p_step is null or p_decision is null or length(memo)>1500 or
   (p_decision in ('information','rejected') and memo !~ '[^[:space:]]') then raise invalid_parameter_value; end if;
 select * into prior from liveschool_internal.teacher_review_events where application=p_application and step=p_step order by event_id desc limit 1;
 if coalesce(prior.event_id,0) is distinct from p_previous or
   (prior.decision=p_decision and (prior.note=memo or p_decision='approved')) then raise exception 'stale_review'; end if;
 if p_step=0 then
  if p_decision not in ('accepted','rejected') or app.status<>'pending' then raise invalid_parameter_value; end if;
  if public.review_teacher_application_as_admin(p_application,p_decision) is not true then raise exception 'conflict'; end if;
 elsif p_step not between 1 and 5 or p_decision not in ('reviewing','information','approved') then
  raise invalid_parameter_value;
 elsif p_decision='approved' and p_step in (4,5) and (app.status<>'accepted' or exists
    (select from public.teacher_intake_records where reference=p_application and kind='application') and not exists
    (select from public.teacher_intake_records where reference=p_application and kind='identity')) then
  raise exception 'agreement_pending';
 end if;
 insert into liveschool_internal.teacher_review_events(application,reviewer,step,decision,note)
 values(p_application,auth.uid(),p_step,p_decision,memo) returning event_id into new_id;
 if p_decision='information' then
  recipient:=coalesce(app.requester_id,(select actor from public.teacher_intake_records where reference=p_application and kind='application'));
  if recipient is null then raise exception 'no_recipient'; end if;
  perform liveschool_internal.notify_event(recipient,'teacher_application',app.id::text||':info:'||new_id,app.id);
 end if;
 return new_id;
end $$;

-- Only the latest outstanding public requests are visible to the matching applicant.
create function public.my_teacher_information(p_application uuid) returns table(step smallint,note text)
language sql stable security definer set search_path='' as $$
 select latest.step,latest.note from (
  select distinct on (e.step) e.step,e.note,e.decision
  from liveschool_internal.teacher_review_events e join public.teacher_applications a on a.id=e.application
  where a.id=p_application and e.step>0 and a.status in ('pending','accepted') and a.teacher_user_id is null
   and auth.uid()=coalesce(a.requester_id,(select actor from public.teacher_intake_records where reference=a.id and kind='application'))
   and (liveschool_internal.messaging_active(auth.uid()) or liveschool_internal.is_verified_teacher_applicant(auth.uid()))
  order by e.step,e.event_id desc
 ) latest where latest.decision='information';
$$;

revoke all on function public.admin_people_rows(text,text,text,text,text),public.admin_review_history(uuid[]),
 public.save_teacher_review(uuid,integer,text,text,bigint),public.my_teacher_information(uuid) from public,anon,authenticated,service_role;
grant execute on function public.admin_people_rows(text,text,text,text,text),public.admin_review_history(uuid[]),
 public.save_teacher_review(uuid,integer,text,text,bigint),public.my_teacher_information(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
