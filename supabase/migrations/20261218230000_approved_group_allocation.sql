begin;
set local lock_timeout='4s';
create table finance.group_allocations(
 order_id uuid primary key references finance.orders(id), group_id uuid not null references public.learning_groups(id),
 approved_by uuid not null references public.profiles(user_id), allocated_at timestamptz not null default clock_timestamp(),
 accepted_minor bigint not null check(accepted_minor>=0)
);
create trigger immutable_allocation before update or delete on finance.group_allocations for each row execute function finance.immutable();
create table finance.group_defaults(singleton boolean primary key default true check(singleton), capacity int not null default 10 check(capacity between 1 and 500));
insert into finance.group_defaults default values;
alter table finance.group_defaults enable row level security;
alter table finance.group_allocations enable row level security;
revoke all on finance.group_defaults,finance.group_allocations from public,anon,authenticated;

create function finance.group_snapshot(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('teacher',g.teacher_id,'grade',c.grade_id,'subject',c.subject_id,'track',c.track,
   'day',g.weekday,'time',g.starts_at_local,'zone',g.timezone,'course',c.id)
 from public.learning_groups g join public.courses c on c.id=g.course_id where g.id=p_id;
$$;
revoke all on function finance.group_snapshot(uuid) from public,anon,authenticated;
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
      where o.student=p_student and (o.group_id=item.group_id or e.group_id=item.group_id) and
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

  if item.group_id is not null then
    perform 1 from public.learning_groups g join public.courses c on c.id=g.course_id
      where g.id=item.group_id and g.course_id=item.course and g.active and g.teacher_id is not null
      and c.grade_id is not null and c.subject_id is not null and c.track in ('arabic','languages')
      and g.weekday between 1 and 7 and g.starts_at_local is not null and g.timezone='Africa/Cairo'
      for share of g,c;
    if not found then raise exception 'incomplete_group' using errcode='22023'; end if;
  end if;
  insert into finance.orders(request_id,payer,student,offer,course,group_id,currency,price_minor,discount_minor,terms,coupon,renewal_of)
  values(p_request,actor,p_student,item.id,item.course,item.group_id,item.currency,item.price_minor,discount,
    jsonb_build_object('title',item.title,'kind',item.kind,'duration_days',item.duration_days,'grace_days',item.grace_days,
      'access_not_before',item.access_not_before) || case when item.group_id is null then '{}'::jsonb else
        jsonb_build_object('allocation',finance.group_snapshot(item.group_id)) end,promo.id,p_renewal) returning id into order_key;
  perform finance.activate(order_key);
  return order_key;
end;
$$;
create or replace function finance.activate(p_order uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare item finance.orders; start_at timestamptz; finish_at timestamptz; paid_at timestamptz; class_key uuid;
begin
  select * into item from finance.orders where id=p_order for update;
  if not found then return false; end if;
  if item.terms ? 'allocation' then
    select group_id into item.group_id from finance.group_allocations where order_id=p_order;
    if not found then return false; end if;
  end if;
  select remedial_id into class_key from finance.offers where id=item.offer;
  if not found or item.cancelled_at is not null or not liveschool_internal.messaging_active(item.student,array['student'])
    or exists(select 1 from finance.entitlements where order_id=item.id)
    or not exists(select 1 from public.courses where id=item.course and status='published')
    or (class_key is null and item.group_id is null and not exists(select 1 from public.course_enrollments where student_id=item.student and course_id=item.course and status='active'))
    or (class_key is not null and not exists(select from public.remedial_memberships m join public.remedial_classes c on c.id=m.class_id
      where c.id=class_key and c.status in ('scheduled','active') and m.student_id=item.student and m.removed_at is null))
    or (item.group_id is not null and not exists(select 1 from public.learning_groups g join public.group_members m on m.group_id=g.id
      where g.id=item.group_id and g.course_id=item.course and g.active and m.student_id=item.student)) then return false; end if;

  if item.payable_minor>0 then
    select c.confirmed_at into paid_at from finance.claims c where c.order_id=item.id and c.state='confirmed';
    if paid_at is null or coalesce((select sum(-amount_minor) from finance.postings where order_id=item.id and kind='refund'),0)>=item.payable_minor
      then return false; end if;
  end if;

  start_at:=greatest(clock_timestamp(),(item.terms->>'access_not_before')::timestamptz,
    (select ends_at from finance.entitlements where order_id=item.renewal_of and revoked_at is null and suspended_at is null));
  finish_at:=start_at+make_interval(days=>(item.terms->>'duration_days')::integer);
  insert into finance.entitlements(order_id,student,course,group_id,starts_at,ends_at,grace_ends_at)
  values(item.id,item.student,item.course,item.group_id,start_at,finish_at,
    finish_at+make_interval(days=>(item.terms->>'grace_days')::integer));
  if item.payable_minor=0 and item.discount_minor>0 then
    insert into finance.postings(course,group_id,currency,kind,amount_minor,order_id,source,actor)
      values(item.course,item.group_id,item.currency,'discount',item.discount_minor,item.id,item.id,item.payer)
      on conflict do nothing;
  end if;
  perform liveschool_internal.notify_event(item.payer,case when item.renewal_of is null then 'finance_activated' else 'finance_renewed' end,item.id::text,item.id);
  return true;
end;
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
    join finance.orders o on o.id=e.order_id and o.student=e.student and o.course=e.course and (o.group_id=e.group_id or exists(select from finance.group_allocations x where x.order_id=o.id and x.group_id=e.group_id))
    join finance.offers f on f.id=o.offer and f.remedial_id is null and f.group_id=o.group_id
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

create function public.group_allocation_queue() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('capacity',(select capacity from finance.group_defaults),'orders',coalesce((
 select jsonb_agg(jsonb_build_object('id',o.id,'student',p.display_name,'title',c.title,'group',g.name,
   'teacher',t.display_name,'amount',o.payable_minor::text,'day',g.weekday,'time',g.starts_at_local) order by o.created_at,o.id)
 from finance.orders o join public.profiles p on p.user_id=o.student join public.courses c on c.id=o.course
 join public.learning_groups g on g.id=o.group_id join public.profiles t on t.user_id=g.teacher_id
 where o.terms ? 'allocation' and o.cancelled_at is null
 and not exists(select from finance.group_allocations a where a.order_id=o.id)
 and (o.payable_minor=0 or exists(select from finance.claims x where x.order_id=o.id and x.state='confirmed'))
 and exists(select from public.course_enrollments e where e.course_id=o.course and e.student_id=o.student and e.status='active')
 ),'[]'::jsonb)) where liveschool_internal.has_active_role(auth.uid(),array['admin']);
$$;

create function public.set_group_capacity(p_capacity integer,p_group uuid default null) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(liveschool_internal.has_active_role(auth.uid(),array['admin']),false) or p_capacity is null or p_capacity not between 1 and 500 then return false; end if;
 if p_group is null then update finance.group_defaults set capacity=p_capacity;
 else update public.learning_groups set capacity=p_capacity where id=p_group; end if;
 return found;
end $$;

create function public.approve_group_order(p_order uuid,p_day integer default null,p_time time default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare o finance.orders; base public.learning_groups; c public.courses; target uuid; day_no int; slot time; n int; actor uuid:=auth.uid();
begin
 if not coalesce(liveschool_internal.has_active_role(actor,array['admin']),false) then raise insufficient_privilege; end if;
 select * into o from finance.orders where id=p_order for update;
 if not found or o.group_id is null or not (o.terms ? 'allocation') or o.cancelled_at is not null then return null; end if;
 select group_id into target from finance.group_allocations where order_id=o.id;
 if found then return target; end if;
 if not coalesce(liveschool_internal.messaging_active(o.student,array['student']),false)
 or not exists(select from finance.managed_courses where course=o.course)
 or (o.payable_minor>0 and not exists(select from finance.claims where order_id=o.id and state='confirmed' and confirmed_at is not null))
 or exists(select from finance.postings where order_id=o.id and kind='refund') then return null; end if;
 perform 1 from public.course_enrollments where student_id=o.student and course_id=o.course and status='active' for share;
 if not found then return null; end if;
 select * into c from public.courses where id=o.course and status='published' for share;
 if not found then return null; end if;
 perform pg_advisory_xact_lock(hashtextextended('allocate:'||(o.terms->'allocation'->>'teacher'),0));
 select * into base from public.learning_groups where id=o.group_id and active and course_id=o.course for update;
 if not found or finance.group_snapshot(base.id) is distinct from o.terms->'allocation'
 or not coalesce(liveschool_internal.messaging_active(base.teacher_id,array['teacher']),false)
 or not exists(select from public.teacher_profiles t where t.user_id=base.teacher_id and t.subject_id=c.subject_id
 and t.onboarding_details->'grades' @> jsonb_build_array(c.grade_id) for share) then return null; end if;
 -- An existing member stays in their actual service on renewal.
 select g.id into target from public.learning_groups g join public.group_members m on m.group_id=g.id
 where m.student_id=o.student and g.course_id=c.id and g.teacher_id=base.teacher_id and g.active
 and (g.id=base.id or exists(select from finance.group_allocations a join finance.orders prior on prior.id=a.order_id
 where a.group_id=g.id and prior.student=o.student and prior.group_id=base.id))
 order by (g.id=base.id) desc,g.id limit 1 for update of g;
 if target is null then
   if liveschool_internal.learning_group_seats_used(base.id)<base.capacity
    or exists(select from public.group_join_requests where group_id=base.id and student_id=o.student
      and (status='paid' or (status='reserved' and expires_at>statement_timestamp()))) then target:=base.id;
   else
     day_no:=coalesce(p_day,base.weekday); slot:=coalesce(p_time,base.starts_at_local);
     if day_no not between 1 and 7 or (p_day is null)<>(p_time is null) then return null; end if;
     select g.id into target from public.learning_groups g where g.active and g.course_id=c.id and g.teacher_id=base.teacher_id
       and g.weekday=day_no and g.starts_at_local=slot and g.timezone=base.timezone and g.fee_minor=base.fee_minor
       and g.id<>base.id and liveschool_internal.learning_group_seats_used(g.id)<g.capacity
       order by g.id limit 1 for update;
     if target is null then
       if exists(select from public.learning_groups where teacher_id=base.teacher_id and active and weekday=day_no and starts_at_local=slot)
         then raise exception 'alternate_slot_required' using errcode='22023'; end if;
       select capacity into n from finance.group_defaults;
       insert into public.learning_groups(id,course_id,teacher_id,name,capacity,fee_minor,weekday,starts_at_local,timezone,active)
       values(gen_random_uuid(),o.course,base.teacher_id,left(base.name,135)||' · '||left(o.id::text,8),n,base.fee_minor,day_no,slot,base.timezone,true)
       returning id into target;
     end if;
   end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(o.student::text||':'||target::text,0));
 if o.renewal_of is null and exists(
   select from finance.orders prior left join finance.entitlements e on e.order_id=prior.id
   where prior.student=o.student and prior.id<>o.id and (prior.group_id=target or e.group_id=target)
   and ((e.order_id is null and prior.cancelled_at is null) or (e.revoked_at is null and e.grace_ends_at>now()))
 ) then raise exception 'existing_group_subscription' using errcode='22023'; end if;
 insert into finance.group_allocations(order_id,group_id,approved_by,accepted_minor) values(o.id,target,actor,o.payable_minor);
 insert into public.group_members(group_id,student_id,enrolled_at) values(target,o.student,clock_timestamp()) on conflict(group_id,student_id) do nothing;
 update public.group_join_requests set status='approved',reviewed_by=actor,reviewed_at=clock_timestamp()
 where group_id=target and student_id=o.student and (status='paid' or (status='reserved' and expires_at>statement_timestamp()));
 perform finance.activate(o.id);
 if not exists(select from finance.entitlements where order_id=o.id and group_id=target and student=o.student)
 then raise exception 'activation failed'; end if;
 insert into public.chat_threads(kind,group_id) values('group',target) on conflict(group_id) do nothing;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select recipient,'group_allocated',o.id::text,target from unnest(array[o.student,base.teacher_id]) recipient on conflict do nothing;
 return target;
end $$;
revoke all on function public.group_allocation_queue(),public.set_group_capacity(integer,uuid),public.approve_group_order(uuid,integer,time) from public,anon;
grant execute on function public.group_allocation_queue(),public.set_group_capacity(integer,uuid),public.approve_group_order(uuid,integer,time) to authenticated;
commit;
