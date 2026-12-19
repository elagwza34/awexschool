begin;
set local lock_timeout='4s';
create or replace function public.finance_place_order(p_offer uuid,p_student uuid,p_request uuid,p_code text default null,p_renewal uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare item finance.offers; prior finance.orders; promo finance.coupons; actor uuid:=auth.uid(); order_key uuid; discount bigint:=0;
begin
  if p_request is null or not finance.student_scope(actor,p_student)
    then raise exception 'finance_denied' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text||':'||p_request::text,0));
  select id into order_key from finance.orders where payer=actor and request_id=p_request;
  if found then
    if not exists(select from finance.orders where id=order_key and offer=p_offer and student=p_student and renewal_of is not distinct from p_renewal)
      then raise exception 'order_request_mismatch' using errcode='22023'; end if;
    return order_key;
  end if;

  select * into item from finance.offers o where o.id=p_offer and o.published_at is not null and o.retired_at is null
    and o.available_from<=clock_timestamp() and (o.available_until is null or o.available_until>clock_timestamp()) for share;
  if not found or not exists(select 1 from public.courses where id=item.course and status='published')
    or (item.group_id is not null and not exists(select 1 from public.learning_groups where id=item.group_id and active))
    then raise exception 'finance_offer_unavailable' using errcode='22023'; end if;

  if item.group_id is null and item.remedial_id is null then
    raise exception 'standalone_course_disabled' using errcode='22023';
  end if;
  if item.group_id is not null and p_renewal is null then
    perform pg_advisory_xact_lock(hashtextextended(p_student::text||':'||item.group_id::text,0));
    if exists(select from finance.orders o left join finance.entitlements e on e.order_id=o.id
      where o.student=p_student and o.group_id=item.group_id and
        ((e.order_id is null and o.cancelled_at is null) or (e.revoked_at is null and e.grace_ends_at>now())))
      then raise exception 'existing_group_subscription' using errcode='22023'; end if;
  end if;
  if p_renewal is not null then
    select * into prior from finance.orders where id=p_renewal and payer=actor and student=p_student and course=item.course
      and group_id is not distinct from item.group_id and terms->>'kind'=item.kind for update;
    if not found or not exists(select 1 from finance.entitlements where order_id=prior.id and revoked_at is null and suspended_at is null)
      then raise exception 'finance_invalid_renewal' using errcode='22023'; end if;
  end if;

  if nullif(trim(p_code),'') is not null then
    select * into promo from finance.coupons where offer=item.id and code=upper(trim(p_code)) and enabled
      and starts_at<=clock_timestamp() and ends_at>clock_timestamp()
      and (restricted_payer is null or restricted_payer=actor) for update;
    if not found or (select count(*) from finance.orders where coupon=promo.id and cancelled_at is null)>=promo.maximum_uses
      or (select count(*) from finance.orders where coupon=promo.id and cancelled_at is null and payer=actor)>=promo.per_payer
      then raise exception 'finance_coupon_unavailable' using errcode='22023'; end if;
    discount:=least(item.price_minor,coalesce(promo.fixed_minor,item.price_minor*promo.percent_bps/10000));
  end if;

  insert into finance.orders(request_id,payer,student,offer,course,group_id,currency,price_minor,discount_minor,terms,coupon,renewal_of)
  values(p_request,actor,p_student,item.id,item.course,item.group_id,item.currency,item.price_minor,discount,
    jsonb_build_object('title',item.title,'kind',item.kind,'duration_days',item.duration_days,'grace_days',item.grace_days,
      'access_not_before',item.access_not_before),promo.id,p_renewal) returning id into order_key;
  perform finance.activate(order_key);
  return order_key;
end;
$$;
create or replace function finance.access_allowed(p_student uuid,p_course uuid,p_group uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select not exists(select 1 from finance.managed_courses where course=p_course)
    or exists(select 1 from finance.legacy_access l where l.student=p_student and l.course=p_course
      and l.group_id is not distinct from p_group)
    or exists(select 1 from finance.entitlements e where e.student=p_student and e.course=p_course
      and not exists(select from finance.orders o join finance.offers f on o.offer=f.id where o.id=e.order_id and f.remedial_id is not null)
      and (e.group_id is not distinct from p_group or (p_group is null and e.group_id is not null and exists(select from public.learning_groups g join public.group_members m on m.group_id=g.id where g.active and g.id=e.group_id and g.course_id=p_course and m.student_id=p_student))) and e.revoked_at is null and e.suspended_at is null
      and e.starts_at<=statement_timestamp() and e.grace_ends_at>statement_timestamp());
$$;
create or replace function public.finance_catalog()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'subscriptions',coalesce((select jsonb_agg(jsonb_build_object(
    'title',o.terms->>'title','kind',case when f.remedial_id is not null then 'remedial' when o.group_id is not null then 'group' else 'course' end,
    'state',finance.current_state(o,e,0,true),'starts_at',e.starts_at,'ends_at',e.ends_at)
    order by e.starts_at desc,o.id) from finance.entitlements e join finance.orders o on o.id=e.order_id
    join finance.offers f on f.id=o.offer where e.student=auth.uid()
      and liveschool_internal.messaging_active(auth.uid(),array['student'])),'[]'::jsonb),
  'students',coalesce((select jsonb_agg(jsonb_build_object('id',p.user_id,'name',p.display_name) order by p.display_name)
    from public.profiles p where finance.student_scope(auth.uid(),p.user_id)),'[]'::jsonb),
  'offers',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'title',o.title,'kind',o.kind,'price_minor',o.price_minor::text,
    'currency',o.currency,'duration_days',o.duration_days,'course_title',case when o.remedial_id is not null then 'فصل تقوية مستقل' when o.group_id is not null then 'مجموعة تشمل مقرر '||c.title else c.title end) order by o.title,o.id)
    from finance.offers o join public.courses c on c.id=o.course where o.published_at is not null and o.retired_at is null
      and (o.group_id is not null or o.remedial_id is not null) and c.status='published' and (o.remedial_id is null or exists(
       select from public.remedial_memberships m join public.remedial_classes rc on rc.id=m.class_id
       where rc.id=o.remedial_id and rc.status in ('scheduled','active') and m.removed_at is null and finance.student_scope(auth.uid(),m.student_id))) and o.available_from<=statement_timestamp()
      and (o.available_until is null or o.available_until>statement_timestamp())
      and liveschool_internal.messaging_active(auth.uid(),array['student','parent'])),'[]'::jsonb),
  'methods',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'kind',m.kind,'label',m.label,'instructions',m.instructions)
    order by m.label) from finance.methods m where m.enabled
      and (m.kind='cash' or exists(select 1 from finance.flags where electronic_receipts))
      and liveschool_internal.messaging_active(auth.uid(),array['student','parent'])),'[]'::jsonb)
 );
$$;

alter table public.remedial_classes add column proposal_mode text check(proposal_mode in ('individual','group')),
 add constraint individual_seat check(proposal_mode is distinct from 'individual' or capacity=1);
create function public.teacher_propose_remedial(p_id uuid,p_name text,p_grade text,p_mode text,p_plan text,p_goals text,p_start date,p_end date)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); subject text;
begin
 if not coalesce(liveschool_internal.messaging_active(actor,array['teacher']),false) then raise insufficient_privilege; end if;
 select t.subject_id into subject from public.teacher_profiles t where t.user_id=actor
 and (t.onboarding_details->'grades') @> jsonb_build_array(p_grade) for share;
 if subject is null then raise insufficient_privilege; end if;
 if p_mode is null or p_mode not in ('individual','group') or nullif(btrim(p_goals),'') is null or nullif(btrim(p_plan),'') is null
   or not isfinite(p_start) or not isfinite(p_end) then raise invalid_parameter_value; end if;
 insert into public.remedial_classes(id,name,description,objectives,grade_id,subject_id,teacher_id,starts_on,ends_on,capacity,status,proposal_mode)
 values(p_id,trim(p_name),trim(p_plan),trim(p_goals),p_grade,subject,actor,p_start,p_end,1,'draft',p_mode);
 insert into public.remedial_activity(class_id,actor_id,event) values(p_id,actor,'created');
 return p_id;
end $$;
revoke all on function public.teacher_propose_remedial(uuid,text,text,text,text,text,date,date) from public,anon;
grant execute on function public.teacher_propose_remedial(uuid,text,text,text,text,text,date,date) to authenticated;

create or replace function public.class_session_join_url(p_session uuid)
returns text language sql stable security definer set search_path='' as $$
  select m.join_url from public.session_meetings m
    join public.class_sessions s on s.id=m.session_id
    left join public.learning_groups g on g.id=s.group_id and g.active and g.teacher_id=s.teacher_id
  where s.id=p_session and s.status='scheduled'
    and (g.id is not null or exists(select 1 from public.remedial_classes c
      where c.id=s.remedial_class_id and c.status='active' and c.teacher_id=s.teacher_id))
    and statement_timestamp() < s.ends_at
    and ((s.teacher_id=auth.uid() and statement_timestamp() >= s.starts_at - interval '15 minutes' and liveschool_internal.messaging_active(auth.uid(),array['teacher']))
      or (statement_timestamp()>=s.starts_at and liveschool_internal.messaging_active(auth.uid(),array['student'])
        and (exists(select 1 from public.group_members gm where gm.group_id=g.id and gm.student_id=auth.uid() and finance.access_allowed(auth.uid(),g.course_id,g.id))
          or exists(select 1 from public.remedial_memberships rm
            where rm.class_id=s.remedial_class_id and rm.student_id=auth.uid() and rm.removed_at is null and finance.remedial_entitled(auth.uid(),rm.class_id)))
        and exists(select 1 from public.session_roster_entries r where r.session_id=s.id and r.student_id=auth.uid())));
$$;
create or replace function liveschool_internal.can_read_course_lessons(p_course_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  actor_id uuid := (select auth.uid());
  course_status text;
  course_teacher uuid;
begin
  if actor_id is null then
    return false;
  end if;

  select c.status, c.teacher_id into course_status, course_teacher
  from public.courses c
  where c.id = p_course_id;
  if not found or course_status <> 'published' then
    return false;
  end if;

  if liveschool_internal.has_active_role(actor_id, array['admin']) then
    return true;
  end if;
  if liveschool_internal.has_active_role(actor_id, array['teacher'])
     and (
       course_teacher = actor_id
       or exists (
         select 1
         from public.learning_groups lg
         where lg.course_id = p_course_id
           and lg.teacher_id = actor_id
           and lg.active = true
       )
     ) then
    return true;
  end if;
  -- A paid group includes its book. An unmanaged course alone is not evidence of payment.
  if liveschool_internal.has_active_role(actor_id,array['student']) and exists(
    select from finance.entitlements e
    join public.learning_groups g on g.id=e.group_id and g.course_id=e.course and g.active
    join public.group_members m on m.group_id=g.id and m.student_id=e.student
    join finance.orders o on o.id=e.order_id and o.student=e.student and o.group_id=e.group_id and o.course=e.course
    join finance.offers f on f.id=o.offer and f.remedial_id is null and f.group_id=g.id
    where e.course=p_course_id and e.student=actor_id and e.suspended_at is null and e.revoked_at is null
    and e.starts_at<=statement_timestamp() and e.grace_ends_at>statement_timestamp()
  ) then return true; end if;
  if liveschool_internal.has_active_role(actor_id, array['student'])
     and exists (
       select 1
       from public.course_enrollments e
       where e.course_id = p_course_id
         and e.status = 'active'
         and e.student_id = actor_id
         and finance.access_allowed(e.student_id,e.course_id,null)
     ) then
    return true;
  end if;
  if liveschool_internal.has_active_role(actor_id, array['parent'])
     and exists (
       select 1
       from public.course_enrollments e
       join public.guardian_links gl on gl.student_id = e.student_id
       where e.course_id = p_course_id
         and e.status = 'active'
         and gl.guardian_id = actor_id
         and finance.access_allowed(e.student_id,e.course_id,null)
         and liveschool_internal.has_active_role(e.student_id, array['student'])
     ) then
    return true;
  end if;
  return false;
end;
$function$;
commit;
