begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
do $guard$ begin if exists(select from finance.agreements) or exists(select from finance.earnings) or exists(select from public.remedial_memberships) then raise exception 'Active service records'; end if; end $guard$;
set local lock_timeout='4s';
set local statement_timeout='45s';
do $check$
begin
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc
     where oid='public.finance_calculate_earning(uuid,uuid,uuid)'::regprocedure)
    is distinct from 'd548460a966f6e52d378b5481ecb5fb5'
 then raise exception 'Unexpected earning function. Reconcile before replacing.'; end if;
end
$check$;
create or replace function public.finance_calculate_earning(p_agreement uuid,p_order uuid,p_session uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare a finance.agreements; key uuid; basis_at timestamptz; service_group uuid; amount bigint;
begin
 select * into a from finance.agreements where id=p_agreement;
 if not finance.allowed(auth.uid(),a.course,'compensation') then raise exception 'finance_denied' using errcode='42501'; end if;
 if a.mode='share' and p_order is not null and p_session is null then
   select c.confirmed_at,o.group_id into basis_at,service_group from finance.orders o join finance.claims c on c.order_id=o.id
   where o.id=p_order and o.course=a.course and (a.group_id is null or o.group_id=a.group_id) and c.state='confirmed';
   amount:=finance.share_amount(p_order,a.share_bps);
 elsif a.mode='fixed' and p_session is not null and p_order is null then
   select s.ends_at,s.group_id into basis_at,service_group from public.class_sessions s join public.learning_groups g on g.id=s.group_id
   where s.id=p_session and not exists(select 1 from public.teacher_earnings legacy where legacy.session_id=s.id) and s.status='completed' and s.teacher_id=a.teacher and g.course_id=a.course
     and (a.group_id is null or s.group_id=a.group_id);
   amount:=a.fixed_minor;
 end if;
 if basis_at is null or basis_at<a.starts_at or (a.ends_at is not null and basis_at>=a.ends_at)
 then raise exception 'finance_earning_ineligible' using errcode='22023'; end if;
 -- A retry always retains the agreement originally booked for this source.
 select id into key from finance.earnings where teacher=a.teacher and order_id is not distinct from p_order
   and session_id is not distinct from p_session;
 if found then return key; end if;
 if service_group is not null and a.group_id is null then
   -- Serialize with finance_agreement for this exact teacher and service.
   perform pg_advisory_xact_lock(hashtextextended(a.teacher::text||':'||a.course::text||':'||service_group::text,0));
   if exists(select from finance.agreements specific
     where specific.teacher=a.teacher and specific.course=a.course and specific.group_id=service_group
       and specific.starts_at<=basis_at and (specific.ends_at is null or basis_at<specific.ends_at))
     then raise exception 'specific_agreement_required' using errcode='22023'; end if;
 end if;
 insert into finance.earnings(agreement,teacher,order_id,session_id,amount_minor,requested_by)
 values(a.id,a.teacher,p_order,p_session,amount,auth.uid()) on conflict do nothing returning id into key;
 return coalesce(key,(select id from finance.earnings where teacher=a.teacher and order_id is not distinct from p_order
    and session_id is not distinct from p_session));
end;
$$;
set local lock_timeout='4s';
set local statement_timeout='45s';
do $checks$ begin
 if exists(with required(routine,digest) as (values
('finance.access_allowed','23e30e0d54b5cdb991074a05146a1e69'),
('finance.activate','cee1e9ad0dd469986cfdbc26b49c1c1c'),
('public.class_session_join_url','26ce4e7d762393b37ff06397979e884e'),
('academic.eligible','7a8580a4e9a53f134b933431d5671ffc'),
('public.finance_calculate_earning','f0a47ba900fc2cdb23a2dfc6177928bf'),
('public.finance_catalog','1ce93c768fa0724e0f404ec685758e8b'),
('public.finance_place_order','81156c696f18cab8b32ac875d6ff62d5'),
('liveschool_internal.remedial_chat_member','e17519d148b2fbf7c27d65e1cbb2017a')
) select r.routine from required r where not exists (select from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname||'.'||p.proname=r.routine and md5(replace(p.prosrc,chr(13),''))=r.digest)) then raise exception 'Reconcile incompatible service dependencies first'; end if;
end $checks$;
alter table finance.offers add column remedial_id uuid references public.remedial_classes,
 add constraint single_service_scope check(remedial_id is null or group_id is null);
create index offers_remedial on finance.offers(remedial_id) where remedial_id is not null;
create function public.finance_remedial_offer(p_course uuid,p_class uuid,p_minor bigint,p_days integer,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $offer$
declare c public.remedial_classes; offer_id uuid;
begin
 if not coalesce(liveschool_internal.has_active_role(auth.uid(),array['admin']) and finance.allowed(auth.uid(),p_course,'offers'),false)
    or nullif(trim(p_reason),'') is null then raise insufficient_privilege; end if;
 select * into c from public.remedial_classes where id=p_class for update;
 if not found or c.status not in ('scheduled','active')
   or not exists(select from public.courses k join finance.managed_courses m on m.course=k.id
      where k.id=p_course and k.status='published' and k.grade_id=c.grade_id and k.subject_id=c.subject_id)
   or exists(select from finance.offers where remedial_id=p_class and (course<>p_course or retired_at is null))
 then raise exception 'invalid_class_or_price' using errcode='22023'; end if;
 if not exists(select from finance.offers where remedial_id=p_class)
    and exists(select from public.remedial_memberships where class_id=p_class and removed_at is null)
 then raise exception 'review_existing_members_before_pricing' using errcode='22023'; end if;
 offer_id:=public.finance_create_offer(p_course,null,left('فصل تقوية · '||c.name,160),
   case when p_minor=0 then 'free' else 'single' end,p_minor,p_days,0,statement_timestamp(),null,null);
 update finance.offers set remedial_id=p_class where id=offer_id;
 if not public.finance_transition_offer(offer_id,true,p_reason) then raise exception 'publication failed'; end if;
 perform finance.log('remedial_price',offer_id,null,jsonb_build_object('class',p_class,'course',p_course),trim(p_reason));
 return offer_id;
end
$offer$;
revoke all on function public.finance_remedial_offer(uuid,uuid,bigint,integer,text) from public,anon,authenticated,service_role;


create function finance.remedial_entitled(p_student uuid,p_class uuid)
returns boolean language sql stable security definer set search_path='' as $access$
 select exists(select from public.remedial_memberships m where m.student_id=p_student and m.class_id=p_class and m.removed_at is null)
 and liveschool_internal.messaging_active(p_student,array['student'])
 and (not exists(select from finance.offers where remedial_id=p_class and published_at is not null)
 or exists(select from finance.entitlements e join finance.orders o on o.id=e.order_id
 join finance.offers f on f.id=o.offer where f.remedial_id=p_class and e.student=p_student
 and e.suspended_at is null and e.revoked_at is null and e.starts_at<=statement_timestamp() and e.grace_ends_at>statement_timestamp()));
$access$;
revoke all on function finance.remedial_entitled(uuid,uuid) from public,anon,authenticated,service_role;

create function finance.validate_service_order() returns trigger
language plpgsql security definer set search_path='' as $order$
declare class_id_value uuid;
begin
 select remedial_id into class_id_value from finance.offers where id=new.offer;
 perform pg_advisory_xact_lock(hashtextextended('purchase:'||new.student::text||':'||
    coalesce(class_id_value,new.group_id,new.course)::text,0));
 if exists(
    select from finance.orders prior join finance.offers f on f.id=prior.offer
    left join finance.entitlements e on e.order_id=prior.id
    where prior.student=new.student and prior.course=new.course
      and (new.renewal_of is null or prior.renewal_of=new.renewal_of)
      and prior.group_id is not distinct from new.group_id
      and f.remedial_id is not distinct from class_id_value
      and ((e.order_id is null and prior.cancelled_at is null)
        or (e.order_id is not null and e.revoked_at is null and e.ends_at>clock_timestamp()))
      and not (prior.payable_minor>0 and coalesce((select -sum(p.amount_minor) from finance.postings p
        where p.order_id=prior.id and p.kind='refund'),0)>=prior.payable_minor))
 then raise exception 'existing_order_or_subscription' using errcode='22023'; end if;
 if new.renewal_of is not null and not exists(
    select from finance.orders o join finance.offers f on f.id=o.offer where o.id=new.renewal_of
      and f.remedial_id is not distinct from class_id_value)
 then raise exception 'renewal_scope' using errcode='22023'; end if;
 if class_id_value is not null then
   perform 1 from public.remedial_memberships m join public.remedial_classes c on c.id=m.class_id
     where c.id=class_id_value and c.status in ('scheduled','active') and m.student_id=new.student and m.removed_at is null for share of m;
   if not found then raise insufficient_privilege; end if;
   new.terms:=new.terms||jsonb_build_object('remedial_id',class_id_value);
 end if;
 return new;
end
$order$;
revoke all on function finance.validate_service_order() from public,anon,authenticated,service_role;
create trigger service_order_scope before insert on finance.orders for each row execute function finance.validate_service_order();

create or replace function academic.eligible(p_exam uuid,p_student uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select liveschool_internal.messaging_active(p_student,array['student']) and exists (
    select 1 from academic.exams x join public.courses c on c.id=x.course

    where x.id=p_exam and c.status='published' and (x.group_id is not null or exists(select from public.course_enrollments e where e.course_id=c.id and e.student_id=p_student and e.status='active'))
      and finance.access_allowed(p_student,x.course,x.group_id)
      and (x.group_id is null or exists (
        select 1 from public.learning_groups g join public.group_members m on m.group_id=g.id
        where g.id=x.group_id and g.course_id=x.course and g.active and m.student_id=p_student
      ))
  );
$$;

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
      and e.group_id is not distinct from p_group and e.revoked_at is null and e.suspended_at is null
      and e.starts_at<=statement_timestamp() and e.grace_ends_at>statement_timestamp());
$$;

create or replace function finance.activate(p_order uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare item finance.orders; start_at timestamptz; finish_at timestamptz; paid_at timestamptz; class_key uuid;
begin
  select * into item from finance.orders where id=p_order for update;
  if not found then return false; end if;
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

create or replace function liveschool_internal.remedial_chat_member(p_class uuid,p_user uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.remedial_classes c where c.id=p_class and c.status='active'
    and ((c.teacher_id=p_user and liveschool_internal.messaging_active(p_user,array['teacher']))
      or (liveschool_internal.messaging_active(p_user,array['student']) and exists(
        select 1 from public.remedial_memberships m where m.class_id=c.id and m.student_id=p_user and m.removed_at is null and finance.remedial_entitled(p_user,c.id)))));
$$;

create or replace function public.class_session_join_url(p_session uuid)
returns text language sql stable security definer set search_path='' as $$
  select m.join_url from public.session_meetings m
    join public.class_sessions s on s.id=m.session_id
    left join public.learning_groups g on g.id=s.group_id and g.active and g.teacher_id=s.teacher_id
  where s.id=p_session and s.status='scheduled'
    and (g.id is not null or exists(select 1 from public.remedial_classes c
      where c.id=s.remedial_class_id and c.status='active' and c.teacher_id=s.teacher_id))
    and statement_timestamp() >= s.starts_at and statement_timestamp() < s.ends_at
    and ((s.teacher_id=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']))
      or (liveschool_internal.messaging_active(auth.uid(),array['student'])
        and (exists(select 1 from public.group_members gm where gm.group_id=g.id and gm.student_id=auth.uid() and finance.access_allowed(auth.uid(),g.course_id,g.id))
          or exists(select 1 from public.remedial_memberships rm
            where rm.class_id=s.remedial_class_id and rm.student_id=auth.uid() and rm.removed_at is null and finance.remedial_entitled(auth.uid(),rm.class_id)))
        and exists(select 1 from public.session_roster_entries r where r.session_id=s.id and r.student_id=auth.uid())));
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
    'currency',o.currency,'duration_days',o.duration_days,'course_title',case when o.remedial_id is not null then 'فصل تقوية مستقل' when o.group_id is not null then 'مجموعة مستقلة' else c.title end) order by o.title,o.id)
    from finance.offers o join public.courses c on c.id=o.course where o.published_at is not null and o.retired_at is null
      and c.status='published' and (o.remedial_id is null or exists(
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

create or replace function public.finance_calculate_earning(p_agreement uuid,p_order uuid,p_session uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare a finance.agreements; key uuid; basis_at timestamptz; service_group uuid; amount bigint;
begin
 select * into a from finance.agreements where id=p_agreement;
 if not finance.allowed(auth.uid(),a.course,'compensation') then raise exception 'finance_denied' using errcode='42501'; end if;
 if a.mode='share' and p_order is not null and p_session is null then
   select c.confirmed_at,o.group_id into basis_at,service_group from finance.orders o join finance.claims c on c.order_id=o.id
   where o.id=p_order and o.course=a.course and not exists(select from finance.offers f where f.id=o.offer and f.remedial_id is not null) and (a.group_id is null or o.group_id=a.group_id) and c.state='confirmed';
   amount:=finance.share_amount(p_order,a.share_bps);
 elsif a.mode='fixed' and p_session is not null and p_order is null then
   select s.ends_at,s.group_id into basis_at,service_group from public.class_sessions s join public.learning_groups g on g.id=s.group_id
   where s.id=p_session and not exists(select 1 from public.teacher_earnings legacy where legacy.session_id=s.id) and s.status='completed' and s.teacher_id=a.teacher and g.course_id=a.course
     and (a.group_id is null or s.group_id=a.group_id);
   amount:=a.fixed_minor;
 end if;
 if basis_at is null or basis_at<a.starts_at or (a.ends_at is not null and basis_at>=a.ends_at)
 then raise exception 'finance_earning_ineligible' using errcode='22023'; end if;
 -- A retry always retains the agreement originally booked for this source.
 select id into key from finance.earnings where teacher=a.teacher and order_id is not distinct from p_order
   and session_id is not distinct from p_session;
 if found then return key; end if;
 if service_group is not null and a.group_id is null then
   -- Serialize with finance_agreement for this exact teacher and service.
   perform pg_advisory_xact_lock(hashtextextended(a.teacher::text||':'||a.course::text||':'||service_group::text,0));
   if exists(select from finance.agreements specific
     where specific.teacher=a.teacher and specific.course=a.course and specific.group_id=service_group
       and specific.starts_at<=basis_at and (specific.ends_at is null or basis_at<specific.ends_at))
     then raise exception 'specific_agreement_required' using errcode='22023'; end if;
 end if;
 insert into finance.earnings(agreement,teacher,order_id,session_id,amount_minor,requested_by)
 values(a.id,a.teacher,p_order,p_session,amount,auth.uid()) on conflict do nothing returning id into key;
 return coalesce(key,(select id from finance.earnings where teacher=a.teacher and order_id is not distinct from p_order
    and session_id is not distinct from p_session));
end;
$$;

-- Retry a paid order only for the exact student and service on readmission.
-- activate locks the order and rechecks eligibility, cancellation and refunds.
create function finance.remedial_member_added()
returns trigger language plpgsql security definer set search_path='' as $member$
declare pending uuid;
begin
 for pending in
   select o.id from finance.orders o join finance.offers f on f.id=o.offer
   where f.remedial_id=new.class_id and o.student=new.student_id and o.cancelled_at is null
     and not exists(select from finance.entitlements e where e.order_id=o.id)
   order by o.id
 loop
   perform finance.activate(pending);
 end loop;
 return new;
end
$member$;
revoke all on function finance.remedial_member_added() from public,anon,authenticated,service_role;
create trigger finance_remedial_membership after insert or update of removed_at on public.remedial_memberships
 for each row when (new.removed_at is null) execute function finance.remedial_member_added();
do $verify$
begin
 if has_function_privilege('authenticated','public.finance_remedial_offer(uuid,uuid,bigint,integer,text)','execute')
 or exists(select from finance.offers) or exists(select from finance.postings)
 or exists(select from finance.entitlements) or exists(select from finance.orders)
 or not exists(select from pg_trigger where tgname='service_order_scope' and tgrelid='finance.orders'::regclass)
 or (select count(*) from public.course_enrollments)<>5
 then raise exception 'Entitlement check failed'; end if;
end $verify$;
rollback;
select to_regprocedure('finance.remedial_entitled(uuid,uuid)') is null and (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='public.finance_calculate_earning(uuid,uuid,uuid)'::regprocedure)='d548460a966f6e52d378b5481ecb5fb5' as rolled_back;
