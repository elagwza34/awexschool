begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

-- A NULL mask preserves the prior contract for legacy links. An empty mask suspends access.
alter table public.guardian_links add column guardian_access text[],
  add constraint valid_guardian_access check (guardian_access is null or (
    coalesce(array_ndims(guardian_access),1)=1 and array_position(guardian_access,null) is null and
    guardian_access <@ array['academic','attendance','assessments','reports','communication','requests','finance','booking','payments','refunds','exports']));
create table liveschool_internal.guardian_access_history(
  id bigint generated always as identity primary key,
  guardian uuid not null, student uuid not null, reviewer uuid not null,
  previous text[], permissions text[] not null, reason text not null,
  changed_at timestamptz not null default clock_timestamp()
);
alter table liveschool_internal.guardian_access_history enable row level security;
revoke all on liveschool_internal.guardian_access_history from public,anon,authenticated,service_role;

create function public.family_access_directory()
returns table(guardian uuid,student uuid,guardian_name text,student_name text,permissions text[],revision text)
language sql stable security definer set search_path='' as $$
  select g.guardian_id,g.student_id,a.display_name::text,b.display_name::text,g.guardian_access,g.xmin::text
  from public.guardian_links g join public.profiles a on a.user_id=g.guardian_id
    join public.profiles b on b.user_id=g.student_id
  where liveschool_internal.messaging_active(auth.uid(),array['admin'])
  order by a.display_name,b.display_name,g.guardian_id,g.student_id
$$;

create function public.review_guardian_access(p_guardian uuid,p_student uuid,p_permissions text[],p_revision text,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare previous_mask text[]; normalized text[];
begin
  if auth.uid() in(p_guardian,p_student) or liveschool_internal.messaging_active(auth.uid(),array['admin']) is not true
    or p_permissions is null or coalesce(array_ndims(p_permissions),1)<>1
    or cardinality(p_permissions)>11 or array_position(p_permissions,null) is not null
    or coalesce(length(trim(p_reason)),0) not between 3 and 500 then return false; end if;
  normalized:=array(select distinct x from unnest(p_permissions) x order by x);
  select guardian_access into previous_mask from public.guardian_links where guardian_id=p_guardian
    and student_id=p_student and xmin::text=p_revision for update;
  if not found then return false; end if;
  if previous_mask is not distinct from normalized then return true;end if;
  update public.guardian_links set guardian_access=normalized where guardian_id=p_guardian and student_id=p_student;
  insert into liveschool_internal.guardian_access_history(guardian,student,reviewer,previous,permissions,reason)
    values(p_guardian,p_student,auth.uid(),previous_mask,normalized,trim(p_reason));
  return true;
exception when check_violation then return false;
end $$;
revoke all on function public.review_guardian_access(uuid,uuid,text[],text,text),public.family_access_directory()
 from public,anon,authenticated,service_role;
grant execute on function public.review_guardian_access(uuid,uuid,text[],text,text),public.family_access_directory() to authenticated;

-- No direct caller can enumerate relationships through this helper.
create function liveschool_internal.scoped_links(p_require text)
returns table(guardian_id uuid,student_id uuid) language sql stable security invoker set search_path='' as $$
  select l.guardian_id,l.student_id from public.guardian_links l
  where l.guardian_access is null or string_to_array(p_require,',') <@ l.guardian_access
$$;
create function liveschool_internal.scoped_family(p_require text,p_actor uuid,p_student uuid)
returns boolean language sql stable security invoker set search_path='' as $$
  select liveschool_internal.family_scope(p_actor,p_student) and (p_actor=p_student or exists(
    select from liveschool_internal.scoped_links(p_require) where guardian_id=p_actor and student_id=p_student))
$$;
create function liveschool_internal.scoped_buyer(p_require text,p_actor uuid,p_student uuid)
returns boolean language sql stable security invoker set search_path='' as $$
  select finance.student_scope(p_actor,p_student) and (p_actor=p_student or exists(
    select from liveschool_internal.scoped_links(p_require) where guardian_id=p_actor and student_id=p_student))
$$;
revoke all on function liveschool_internal.scoped_links(text),liveschool_internal.scoped_family(text,uuid,uuid),
 liveschool_internal.scoped_buyer(text,uuid,uuid) from public,anon,authenticated,service_role;

-- Keep the existing business logic, grants, ownership, and function signatures.
-- Resolve only the reviewed read sites. No dynamic names or SQL are accepted from callers.
do $migration$
declare f record; original text; updated text; replacement text;
begin
 for f in
  select p.oid,p.proname,p.prosecdef,m.kind,m.required from (values
    ('liveschool_internal','can_access_attendance_session','link','attendance'),
    ('liveschool_internal','can_read_attendance_row','link','attendance'),
    ('liveschool_internal','can_read_course_lessons','link','academic'),
    ('liveschool_internal','messaging_academic','link','communication'),
    ('liveschool_internal','messaging_guardian_notification_visible','link','communication,academic,attendance,assessments,reports,finance'),
    ('liveschool_internal','notify_learner','link','communication,academic,attendance,assessments,reports,finance'),
    ('liveschool_internal','remedial_learner','link','academic'),
    ('liveschool_internal','validate_enrollment_identity','link','booking'),
    ('public','messaging_contact_list','link','communication'),
    ('public','request_course_enrollment','link','booking'),
    ('public','read_lesson_progress','link','reports'),
    ('public','exam_results','link','assessments'),
    ('public','selected_exam_results','link','assessments'),
    ('public','published_exam_scores','family','assessments'),
    ('public','family_learning_report','family','reports,assessments'),
    ('public','guardian_day_summary','family','academic'),
    ('public','learner_periods','family','reports,attendance'),
    ('public','operation_history','family','reports'),
    ('public','remedial_evaluations','family','reports,assessments'),
    ('public','student_indicator_policy','family','reports'),
    ('public','submit_operation','family','requests'),
    ('public','decide_operation','family','requests'),
    ('finance','submit_line','buyer','payments'),
    ('finance','send_expiry_notices','buyer','finance'),
    ('public','finance_place_order','buyer','booking'),
    ('public','finance_cancel_order','buyer','booking'),
    ('public','finance_catalog','buyer','booking'),
    ('public','finance_request_refund','buyer','refunds'),
    ('public','refund_items','buyer','finance,refunds'),
    ('public','finance_receipt_read_allowed','buyer','finance'),
    ('public','finance_receipt_insert_allowed','buyer','payments'),
    ('public','finance_submit_payment','buyer','payments'),
    ('public','finance_my_orders','buyer','finance'),
    ('public','booking_payment_summary','buyer','finance'),
    ('public','student_term_holds','buyer','finance'),
    ('public','reporting_activity','buyer','reports')
  ) m(s,n,kind,required)
  join pg_namespace ns on ns.nspname=m.s join pg_proc p on p.pronamespace=ns.oid and p.proname=m.n
 loop
  if not f.prosecdef then raise exception 'Unexpected execution context %',f.proname; end if;
  original:=pg_get_functiondef(f.oid);
  if f.kind='link' then
    updated:=replace(original,'public.guardian_links',format('liveschool_internal.scoped_links(%L)',f.required));
  elsif f.kind='family' then
    updated:=replace(original,'liveschool_internal.family_scope(',format('liveschool_internal.scoped_family(%L,',f.required));
    if f.proname='guardian_day_summary' then
      updated:=replace(updated,'''rate'',round(100.0*attended/nullif(resolved,0))',
       '''rate'',case when liveschool_internal.scoped_family(''attendance'',auth.uid(),p_student) then round(100.0*attended/nullif(resolved,0)) end');
    end if;
  else
    replacement:=format('liveschool_internal.scoped_buyer(%L,',f.required);
    updated:=replace(original,'finance.student_scope(',replacement);
    if f.proname='reporting_activity' then
      updated:=replace(updated,replacement||'caller_id, o.student)','liveschool_internal.scoped_buyer(''finance'',caller_id, o.student)');
      updated:=replace(updated,replacement||'caller_id, t.student)','liveschool_internal.scoped_buyer(''reports,assessments'',caller_id, t.student)');
      updated:=replace(updated,replacement||'caller_id, r.student_id)','liveschool_internal.scoped_buyer(''reports,attendance'',caller_id, r.student_id)');
    end if;
  end if;
  if updated=original then raise exception 'Missing scope site %',f.proname; end if;
  execute updated;
 end loop;
end $migration$;

do $policies$
begin
 if exists(select from pg_policies where schemaname='public' and tablename='guardian_links' and policyname='Guardians can read their links') then
   create policy guardian_access_suspension on public.guardian_links as restrictive for select to authenticated
     using(guardian_id<>auth.uid() or guardian_access is null or cardinality(guardian_access)>0);
 end if;
 if exists(select from pg_policies where schemaname='public' and tablename='course_enrollments' and policyname='Guardians can read linked student enrollments') then
   alter policy "Guardians can read linked student enrollments" on public.course_enrollments using(
    liveschool_internal.has_active_role(auth.uid(),array['parent']) and liveschool_internal.has_active_role(student_id,array['student'])
    and exists(select from public.guardian_links g where g.guardian_id=auth.uid() and g.student_id=course_enrollments.student_id
      and (g.guardian_access is null or 'academic'=any(g.guardian_access))));
 end if;
end $policies$;
create function public.review_scoped_family_link(p_id uuid,p_student uuid,p_evidence text,p_permissions text[])
returns boolean language plpgsql security definer set search_path='' as $$
declare r liveschool_internal.family_requests; rev text;
begin
 if liveschool_internal.messaging_active(auth.uid(),array['admin']) is not true or coalesce(cardinality(p_permissions),0)=0 then return false; end if;
 if p_student is not null then
   if public.approve_family_intake(p_id,p_student,p_evidence,true) is not true then return false;end if;
 elsif public.review_family_link(p_id,true,p_evidence,true) is not true then return false;end if;
 select * into strict r from liveschool_internal.family_requests where id=p_id;
 select xmin::text into rev from public.guardian_links where guardian_id=r.guardian and student_id=r.student;
 if rev is null or public.review_guardian_access(r.guardian,r.student,p_permissions,rev,p_evidence) is not true then
   raise exception 'scope unavailable';
 end if;
 return true;
exception when raise_exception then return false;
end $$;

create function public.guardian_order_actions()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(o.id,jsonb_build_object('child',p.display_name,
    'payments',liveschool_internal.scoped_buyer('payments',auth.uid(),o.student),
    'booking',liveschool_internal.scoped_buyer('booking',auth.uid(),o.student),
    'exports',liveschool_internal.scoped_buyer('exports',auth.uid(),o.student))),'{}')
 from finance.orders o join public.profiles p on p.user_id=o.student
 where o.payer=auth.uid() and o.student<>auth.uid() and liveschool_internal.scoped_buyer('finance',auth.uid(),o.student)
$$;
revoke all on function public.review_scoped_family_link(uuid,uuid,text,text[]),public.guardian_order_actions() from public,anon,authenticated,service_role;
grant execute on function public.review_scoped_family_link(uuid,uuid,text,text[]),public.guardian_order_actions() to authenticated;
create table liveschool_internal.guardian_carts(
 payer uuid not null, request uuid not null, lines jsonb not null, orders uuid[] not null,
 created_at timestamptz not null default clock_timestamp(),primary key(payer,request)
);
alter table liveschool_internal.guardian_carts enable row level security;
revoke all on liveschool_internal.guardian_carts from public,anon,authenticated,service_role;

create function public.place_family_cart(p_request uuid,p_lines jsonb) returns uuid[]
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); line record; prior liveschool_internal.guardian_carts;
 ids uuid[]:='{}'; k uuid; seats int;
begin
 if p_request is null or liveschool_internal.messaging_active(actor,array['parent']) is not true
   or jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 50
   then raise exception 'invalid_cart'; end if;
 perform pg_advisory_xact_lock(hashtextextended('family:'||actor::text||p_request::text,0));
 if exists(select from jsonb_to_recordset(p_lines) x(student uuid,offer uuid)
    where student is null or offer is null or actor=student or liveschool_internal.scoped_buyer('booking',actor,student) is not true)
   then raise exception 'invalid_cart';end if;
 select * into prior from liveschool_internal.guardian_carts where payer=actor and request=p_request;
 if found then
   if prior.lines<>p_lines then raise exception 'changed_cart';end if;
   return prior.orders;
 end if;
 for line in select x.*,f.group_id from jsonb_to_recordset(p_lines) x(student uuid,offer uuid,price bigint)
   join finance.offers f on f.id=x.offer and x.price=f.price_minor and x.price>0
   where f.group_id is not null and f.remedial_id is null order by f.group_id,x.student,x.offer for share of f
 loop
   select capacity into seats from public.learning_groups where id=line.group_id and active for update;
   if seats is null or seats<=(select count(*) from public.group_members where group_id=line.group_id)
     or exists(select from public.group_members where group_id=line.group_id and student_id=line.student)
     then raise exception 'unavailable_cart';end if;
   k:=public.finance_place_order(line.offer,line.student,gen_random_uuid(),null,null);
   if k is null or not exists(select from finance.orders where id=k and payer=actor and student=line.student and price_minor=line.price)
     then raise exception 'unavailable_cart';end if;
   ids:=array_append(ids,k);
 end loop;
 if cardinality(ids)<>jsonb_array_length(p_lines) then raise exception 'stale_cart';end if;
 insert into liveschool_internal.guardian_carts(payer,request,lines,orders) values(actor,p_request,p_lines,ids);
 return ids;
end $$;
revoke all on function public.place_family_cart(uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.place_family_cart(uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
