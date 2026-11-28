create schema finance;
revoke all on schema finance from public,anon,authenticated;

create table finance.delegations (
  actor uuid references public.profiles(user_id), course uuid references public.courses(id),
  permission text check (permission in ('offers','review','confirm','discounts','refunds','report','expenses','compensation','payouts','accounting')),
  primary key(actor,course,permission)
);
create table finance.audit (
  id bigint generated always as identity primary key, actor uuid not null,
  action text not null, target uuid not null, prior jsonb, current_value jsonb,
  reason text not null, recorded_at timestamptz not null default clock_timestamp()
);
create table finance.methods (
  id uuid primary key default gen_random_uuid(),
  kind text not null check(kind in ('bank','instapay','wallet','cash')),
  account_scope text not null check(length(trim(account_scope)) between 1 and 100),
  label text not null check(length(trim(label)) between 1 and 100),
  instructions text not null, enabled boolean not null default false,
  unique(kind,account_scope)
);
create table finance.offers (
  id uuid primary key default gen_random_uuid(),
  course uuid not null references public.courses(id),
  group_id uuid references public.learning_groups(id),
  title text not null check(length(trim(title)) between 1 and 160),
  kind text not null check(kind in ('single','monthly','term','annual','free')),
  currency text not null default 'EGP' check(currency='EGP'),
  price_minor bigint not null check(price_minor between 0 and 999999999999),
  duration_days integer not null check(duration_days between 1 and 3650),
  grace_days integer not null default 0 check(grace_days between 0 and 365),
  available_from timestamptz not null, available_until timestamptz,
  access_not_before timestamptz,
  published_at timestamptz, retired_at timestamptz,
  check((price_minor=0)=(kind='free')),
  check(available_until is null or available_until>available_from)
);
create table finance.coupons (
  id uuid primary key default gen_random_uuid(),
  offer uuid not null references finance.offers(id),
  code text not null check(code ~ '^[A-Z0-9_-]{2,40}$'),
  fixed_minor bigint check(fixed_minor>=0),
  percent_bps integer check(percent_bps between 1 and 10000),
  starts_at timestamptz not null, ends_at timestamptz not null,
  restricted_payer uuid references public.profiles(user_id),
  maximum_uses integer not null check(maximum_uses>0),
  per_payer integer not null check(per_payer>0),
  enabled boolean not null default true,
  check((fixed_minor is null)<>(percent_bps is null)),
  check(ends_at>starts_at),
  unique(offer,code)
);
create table finance.orders (
  id uuid primary key default gen_random_uuid(), request_id uuid not null,
  payer uuid not null references public.profiles(user_id), student uuid not null references public.profiles(user_id),
  offer uuid not null references finance.offers(id), course uuid not null references public.courses(id),
  group_id uuid references public.learning_groups(id), currency text not null check(currency='EGP'),
  price_minor bigint not null check(price_minor>=0), discount_minor bigint not null check(discount_minor between 0 and price_minor),
  payable_minor bigint generated always as (price_minor-discount_minor) stored,
  terms jsonb not null, coupon uuid references finance.coupons(id),
  renewal_of uuid references finance.orders(id),
  created_at timestamptz not null default clock_timestamp(), cancelled_at timestamptz,
  unique(payer,request_id)
);
create unique index finance_single_renewal on finance.orders(renewal_of) where renewal_of is not null and cancelled_at is null;
create index finance_orders_course on finance.orders(course,created_at);
create table finance.claims (
  id uuid primary key default gen_random_uuid(), request_id uuid not null,
  order_id uuid not null references finance.orders(id), submitted_by uuid not null references public.profiles(user_id),
  method uuid references finance.methods(id), reference_code text not null check(length(reference_code) between 2 and 100),
  receipt_key text, state text not null default 'pending' check(state in ('pending','under_review','confirmed','rejected')),
  reviewed_by uuid references public.profiles(user_id), confirmed_by uuid references public.profiles(user_id),
  created_at timestamptz not null default clock_timestamp(), confirmed_at timestamptz,
  unique(submitted_by,request_id)
);
create unique index finance_unique_payment_reference on finance.claims(method,reference_code);
create unique index finance_one_pending_payment on finance.claims(order_id) where state in ('pending','under_review','confirmed');
create table finance.entitlements (
  order_id uuid primary key references finance.orders(id), student uuid not null references public.profiles(user_id),
  course uuid not null references public.courses(id), group_id uuid references public.learning_groups(id),
  starts_at timestamptz not null, ends_at timestamptz not null, grace_ends_at timestamptz not null,
  revoked_at timestamptz, suspended_at timestamptz, check(starts_at<ends_at and ends_at<=grace_ends_at)
);
create index finance_student_entitlements on finance.entitlements(student,course,group_id,grace_ends_at) where revoked_at is null;
create table finance.refunds (
  id uuid primary key default gen_random_uuid(), claim uuid not null references finance.claims(id),
  request_id uuid not null, requested_by uuid not null references public.profiles(user_id),
  amount_minor bigint not null check(amount_minor>0), reason text not null,
  approved_by uuid references public.profiles(user_id), approved_at timestamptz,
  settled_by uuid references public.profiles(user_id), settled_at timestamptz, settlement_reference text,
  unique(requested_by,request_id)
);
create table finance.postings (
  id bigint generated always as identity primary key,
  course uuid references public.courses(id), group_id uuid references public.learning_groups(id),
  currency text not null check(currency='EGP'),
  kind text not null check(kind in ('collection','discount','refund','earning','earning_adjustment','payout','expense','adjustment','revenue_recognized')),
  amount_minor bigint not null check(amount_minor<>0),
  order_id uuid references finance.orders(id), source uuid not null,
  actor uuid not null, posted_at timestamptz not null default clock_timestamp(),
  unique(kind,source)
);
create index finance_posting_course_date on finance.postings(course,posted_at);
create table finance.flags (
  id boolean primary key check(id), electronic_receipts boolean not null default false
);
insert into finance.flags(id) values(true);

do $rls$
declare target text;
begin
  for target in select tablename from pg_tables where schemaname='finance' loop
    execute format('alter table finance.%I enable row level security',target);
  end loop;
end
$rls$;
revoke all on all tables in schema finance from public,anon,authenticated;

create function finance.immutable()
returns trigger language plpgsql set search_path='' as $$
begin
  raise exception 'financial_history_is_append_only' using errcode='23000';
end;
$$;
create trigger finance_posting_immutable before update or delete on finance.postings
for each row execute function finance.immutable();
create trigger finance_audit_immutable before update or delete on finance.audit
for each row execute function finance.immutable();

create function finance.allowed(p_actor uuid,p_course uuid,p_permission text)
returns boolean language sql stable security definer set search_path='' as $$
 select liveschool_internal.messaging_active(p_actor,null) and exists (
   select 1 from finance.delegations d where d.actor=p_actor and d.course=p_course and d.permission=p_permission
     and (liveschool_internal.messaging_active(p_actor,array['owner','admin'])
       or (p_permission='report' and liveschool_internal.messaging_active(p_actor,array['manager']))
       or (p_permission='review' and liveschool_internal.messaging_active(p_actor,array['customer_service'])))
 );
$$;

create function finance.student_scope(p_actor uuid,p_student uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select liveschool_internal.messaging_active(p_student,array['student']) and (
    (p_actor=p_student and liveschool_internal.messaging_active(p_actor,array['student']))
    or (liveschool_internal.messaging_active(p_actor,array['parent']) and exists(
      select 1 from public.guardian_links where guardian_id=p_actor and student_id=p_student
    ))
  );
$$;

create function finance.log(p_action text,p_id uuid,p_prior jsonb,p_current jsonb,p_reason text)
returns void language sql security definer set search_path='' as $$
  insert into finance.audit(actor,action,target,prior,current_value,reason)
    values(auth.uid(),p_action,p_id,p_prior,p_current,p_reason);
$$;

create function public.finance_delegate(p_actor uuid,p_course uuid,p_permission text,p_grant boolean,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare changed integer;
begin
  if not liveschool_internal.messaging_active(auth.uid(),array['owner']) or p_grant is null
    or nullif(trim(p_reason),'') is null or p_permission is null
    or p_permission not in ('offers','review','confirm','discounts','refunds','report','expenses','compensation','payouts','accounting')
    then raise exception 'finance_denied' using errcode='42501'; end if;
  if p_grant then
    insert into finance.delegations values(p_actor,p_course,p_permission) on conflict do nothing;
  else
    delete from finance.delegations where actor=p_actor and course=p_course and permission=p_permission;
  end if;
  get diagnostics changed=row_count;
  if changed>0 then
    perform finance.log('finance_scope',p_actor,
      jsonb_build_object('course',p_course,'permission',p_permission,'granted',not p_grant),
      jsonb_build_object('course',p_course,'permission',p_permission,'granted',p_grant),trim(p_reason));
  end if;
  return changed>0;
end;
$$;

create function public.finance_method(p_kind text,p_account text,p_label text,p_instructions text,p_enabled boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare item finance.methods;
begin
  if not liveschool_internal.messaging_active(auth.uid(),array['owner']) or p_enabled is null
    then raise exception 'finance_denied' using errcode='42501'; end if;
  insert into finance.methods(kind,account_scope,label,instructions,enabled)
  values(p_kind,upper(trim(p_account)),trim(p_label),coalesce(p_instructions,''),p_enabled)
  on conflict(kind,account_scope) do update set label=excluded.label,instructions=excluded.instructions,enabled=excluded.enabled
  returning * into item;
  perform finance.log('method_configuration',item.id,null,jsonb_build_object('kind',item.kind,'enabled',item.enabled),'Configured manual payment method');
  return item.id;
end;
$$;

create function public.finance_create_offer(p_course uuid,p_group uuid,p_title text,p_kind text,p_minor bigint,
 p_days integer,p_grace integer,p_from timestamptz,p_until timestamptz,p_access_from timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare item uuid;
begin
  if not finance.allowed(auth.uid(),p_course,'offers') or (p_group is not null and not exists(
     select 1 from public.learning_groups where id=p_group and course_id=p_course and active))
  then raise exception 'finance_denied' using errcode='42501'; end if;
  insert into finance.offers(course,group_id,title,kind,price_minor,duration_days,grace_days,available_from,available_until,access_not_before)
  values(p_course,p_group,trim(p_title),p_kind,p_minor,p_days,coalesce(p_grace,0),p_from,p_until,p_access_from)
  returning id into item;
  perform finance.log('offer_draft',item,null,jsonb_build_object('course',p_course,'price_minor',p_minor),'Created unpublished offer');
  return item;
end;
$$;

create function public.finance_transition_offer(p_offer uuid,p_publish boolean,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare item finance.offers;
begin
  select * into item from finance.offers where id=p_offer for update;
  if not found or not finance.allowed(auth.uid(),item.course,'offers') or p_publish is null or nullif(trim(p_reason),'') is null
     then raise exception 'finance_denied' using errcode='42501'; end if;
  if item.retired_at is not null or (p_publish and item.published_at is not null) then return false; end if;
  if p_publish and (not exists(select 1 from public.courses where id=item.course and status='published')
    or (item.group_id is not null and not exists(select 1 from public.learning_groups
      where id=item.group_id and course_id=item.course and active))) then return false; end if;
  update finance.offers set published_at=case when p_publish then clock_timestamp() else published_at end,
    retired_at=case when not p_publish then clock_timestamp() end where id=item.id;
  perform finance.log('offer_state',item.id,jsonb_build_object('published',item.published_at is not null),
    jsonb_build_object('published',p_publish),trim(p_reason));
  return true;
end;
$$;

create function public.finance_coupon(p_offer uuid,p_code text,p_fixed bigint,p_rate integer,p_start timestamptz,
 p_end timestamptz,p_total integer,p_per_payer integer,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $$
declare scope uuid; item uuid;
begin
  select course into scope from finance.offers where id=p_offer;
  if not finance.allowed(auth.uid(),scope,'discounts') or nullif(trim(p_reason),'') is null
    then raise exception 'finance_denied' using errcode='42501'; end if;
  insert into finance.coupons(offer,code,fixed_minor,percent_bps,starts_at,ends_at,maximum_uses,per_payer)
  values(p_offer,upper(trim(p_code)),p_fixed,p_rate,p_start,p_end,p_total,p_per_payer) returning id into item;
  perform finance.log('coupon_created',item,null,jsonb_build_object('offer',p_offer,'fixed',p_fixed,'basis_points',p_rate),trim(p_reason));
  return item;
end;
$$;

create function public.finance_coupon_enabled(p_coupon uuid,p_enabled boolean,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare item finance.coupons; scope uuid;
begin
  select * into item from finance.coupons where id=p_coupon for update;
  select course into scope from finance.offers where id=item.offer;
  if not finance.allowed(auth.uid(),scope,'discounts') or p_enabled is null or nullif(trim(p_reason),'') is null
    then raise exception 'finance_denied' using errcode='42501'; end if;
  if item.enabled=p_enabled then return false; end if;
  update finance.coupons set enabled=p_enabled where id=item.id;
  perform finance.log('coupon_state',item.id,to_jsonb(item.enabled),to_jsonb(p_enabled),trim(p_reason));
  return true;
end;
$$;

create function finance.activate(p_order uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare item finance.orders; start_at timestamptz; finish_at timestamptz; paid_at timestamptz;
begin
  select * into item from finance.orders where id=p_order for update;
  if not found or item.cancelled_at is not null or not liveschool_internal.messaging_active(item.student,array['student'])
    or exists(select 1 from finance.entitlements where order_id=item.id)
    or not exists(select 1 from public.courses where id=item.course and status='published')
    or not exists(select 1 from public.course_enrollments where student_id=item.student and course_id=item.course and status='active')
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

create function public.finance_place_order(p_offer uuid,p_student uuid,p_request uuid,p_code text default null,p_renewal uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare item finance.offers; prior finance.orders; promo finance.coupons; actor uuid:=auth.uid(); order_key uuid; discount bigint:=0;
begin
  if p_request is null or not finance.student_scope(actor,p_student)
    then raise exception 'finance_denied' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text||':'||p_request::text,0));
  select id into order_key from finance.orders where payer=actor and request_id=p_request;
  if found then return order_key; end if;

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

create function public.finance_submit_payment(p_order uuid,p_method uuid,p_reference text,p_request uuid,p_receipt text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare item finance.orders; method finance.methods; actor uuid:=auth.uid(); claim_key uuid; reference_code text;
begin
  select * into item from finance.orders where id=p_order and payer=actor for update;
  if not found or not finance.student_scope(actor,item.student) or p_request is null then raise exception 'finance_denied' using errcode='42501'; end if;
  select id into claim_key from finance.claims where submitted_by=actor and request_id=p_request and order_id=item.id;
  if found then return claim_key; end if;
  select * into method from finance.methods where id=p_method and enabled;
  reference_code:=upper(regexp_replace(trim(p_reference),'[[:space:]]','','g'));
  if not found or item.cancelled_at is not null or item.payable_minor<=0 or reference_code is null
    or reference_code !~ '^[A-Z0-9._/-]{2,100}$'
    or (method.kind='cash' and p_receipt is not null)
    or (method.kind<>'cash' and (
      not exists(select 1 from finance.flags where electronic_receipts)
      or p_receipt is null or p_receipt not like actor::text||'/'||item.id::text||'/%'
      or not exists(select 1 from storage.objects where bucket_id='finance-receipts' and name=p_receipt)))
    then raise exception 'finance_invalid_payment' using errcode='22023'; end if;
  insert into finance.claims(request_id,order_id,submitted_by,method,reference_code,receipt_key)
    values(p_request,item.id,actor,method.id,reference_code,p_receipt) returning id into claim_key;
  perform liveschool_internal.notify_event(actor,'finance_payment_submitted',claim_key::text,item.id);
  return claim_key;
end;
$$;

create function public.finance_review_payment(p_claim uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare item finance.claims; scope uuid;
begin
  select * into item from finance.claims where id=p_claim for update;
  select course into scope from finance.orders where id=item.order_id;
  if not finance.allowed(auth.uid(),scope,'review')
    or not liveschool_internal.messaging_active(auth.uid(),array['owner','admin'])
    or item.submitted_by=auth.uid() or nullif(trim(p_reason),'') is null
    then raise exception 'finance_denied' using errcode='42501'; end if;
  if item.state<>'pending' then return false; end if;
  update finance.claims set state='under_review',reviewed_by=auth.uid() where id=item.id;
  perform finance.log('payment_review',item.id,to_jsonb(item.state),'"under_review"',trim(p_reason));
  return true;
end;
$$;

create function public.finance_settle_payment(p_claim uuid,p_confirm boolean,p_verified_minor bigint,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare claim finance.claims; item finance.orders; new_state text; actor uuid:=auth.uid();
begin
  select * into claim from finance.claims where id=p_claim for update;
  select * into item from finance.orders where id=claim.order_id for update;
  if not finance.allowed(actor,item.course,'confirm') or claim.reviewed_by is null or claim.reviewed_by=actor
    or claim.submitted_by=actor or p_confirm is null or nullif(trim(p_reason),'') is null
    then raise exception 'finance_denied' using errcode='42501'; end if;
  new_state:=case when p_confirm then 'confirmed' else 'rejected' end;
  if claim.state=new_state then return false; end if;
  if claim.state<>'under_review' or item.cancelled_at is not null
    or (p_confirm and p_verified_minor is distinct from item.payable_minor)
    then raise exception 'finance_invalid_confirmation' using errcode='22023'; end if;

  update finance.claims set state=new_state,confirmed_by=actor,
    confirmed_at=case when p_confirm then clock_timestamp() end where id=claim.id;
  if p_confirm then
    insert into finance.postings(course,group_id,currency,kind,amount_minor,order_id,source,actor)
      values(item.course,item.group_id,item.currency,'collection',item.payable_minor,item.id,claim.id,actor);
    if item.discount_minor>0 then
      insert into finance.postings(course,group_id,currency,kind,amount_minor,order_id,source,actor)
        values(item.course,item.group_id,item.currency,'discount',item.discount_minor,item.id,item.id,actor)
        on conflict do nothing;
    end if;
    perform finance.activate(item.id);
  end if;
  perform finance.log('payment_decision',claim.id,to_jsonb(claim.state),to_jsonb(new_state),trim(p_reason));
  perform liveschool_internal.notify_event(item.payer,'finance_payment_'||new_state,claim.id::text,item.id);
  return true;
end;
$$;

create function public.finance_request_refund(p_claim uuid,p_minor bigint,p_request uuid,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $$
declare claim finance.claims; item finance.orders; actor uuid:=auth.uid(); refund_key uuid;
begin
  select * into claim from finance.claims where id=p_claim and state='confirmed' for update;
  select * into item from finance.orders where id=claim.order_id;
  if item.id is null or (not finance.allowed(actor,item.course,'refunds') and
    (item.payer is distinct from actor or not finance.student_scope(actor,item.student)))
    or p_request is null or p_minor is null or p_minor not between 1 and item.payable_minor or nullif(trim(p_reason),'') is null
    then raise exception 'finance_denied' using errcode='42501'; end if;
  select r.id into refund_key from finance.refunds r where r.requested_by=actor and r.request_id=p_request and r.claim=p_claim;
  if found then return refund_key; end if;
  insert into finance.refunds(claim,request_id,requested_by,amount_minor,reason)
    values(claim.id,p_request,actor,p_minor,trim(p_reason)) returning id into refund_key;
  perform finance.log('refund_requested',refund_key,null,to_jsonb(p_minor),trim(p_reason));
  return refund_key;
end;
$$;

create function public.finance_approve_refund(p_refund uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare refund finance.refunds; claim finance.claims; item finance.orders; actor uuid:=auth.uid();
begin
  select * into refund from finance.refunds where id=p_refund;
  select * into claim from finance.claims where id=refund.claim for update;
  select * into refund from finance.refunds where id=p_refund for update;
  select * into item from finance.orders where id=claim.order_id;
  if not finance.allowed(actor,item.course,'refunds') or actor in (refund.requested_by,item.payer)
    or nullif(trim(p_reason),'') is null then raise exception 'finance_denied' using errcode='42501'; end if;
  if refund.approved_at is not null then return false; end if;
  if refund.amount_minor+coalesce((select sum(amount_minor) from finance.refunds existing
    where existing.claim=claim.id and existing.approved_at is not null),0)>item.payable_minor
    then raise exception 'finance_refund_exceeds_balance' using errcode='22023'; end if;
  update finance.refunds set approved_by=actor,approved_at=clock_timestamp() where id=refund.id;
  perform finance.log('refund_approved',refund.id,null,to_jsonb(refund.amount_minor),trim(p_reason));
  perform liveschool_internal.notify_event(item.payer,'finance_refund_approved',refund.id::text,item.id);
  return true;
end;
$$;

create unique index finance_refund_settlement_reference on finance.refunds(claim,settlement_reference)
where settlement_reference is not null;

create function public.finance_settle_refund(p_refund uuid,p_reference text,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare refund finance.refunds; claim finance.claims; item finance.orders; actor uuid:=auth.uid(); ref text; refunded numeric;
begin
  select * into refund from finance.refunds where id=p_refund;
  select * into claim from finance.claims where id=refund.claim for update;
  select * into refund from finance.refunds where id=p_refund for update;
  select * into item from finance.orders where id=claim.order_id for update;
  ref:=upper(regexp_replace(trim(p_reference),'[[:space:]]','','g'));
  if not finance.allowed(actor,item.course,'refunds') or refund.approved_at is null
    or actor in (refund.approved_by,refund.requested_by,item.payer)
    or ref is null or ref !~ '^[A-Z0-9._/-]{2,100}$' or nullif(trim(p_reason),'') is null
    then raise exception 'finance_denied' using errcode='42501'; end if;
  if refund.settled_at is not null then return false; end if;
  select coalesce(sum(-p.amount_minor),0) into refunded from finance.postings p where p.order_id=item.id and p.kind='refund';
  if refunded+refund.amount_minor>item.payable_minor then raise exception 'finance_refund_exceeds_balance' using errcode='22023'; end if;
  update finance.refunds set settled_by=actor,settled_at=clock_timestamp(),settlement_reference=ref where id=refund.id;
  insert into finance.postings(course,group_id,currency,kind,amount_minor,order_id,source,actor)
    values(item.course,item.group_id,item.currency,'refund',-refund.amount_minor,item.id,refund.id,actor);
  if refunded+refund.amount_minor=item.payable_minor then
    update finance.entitlements set revoked_at=clock_timestamp() where order_id=item.id and revoked_at is null;
  end if;
  perform finance.log('refund_settled',refund.id,null,jsonb_build_object('amount',refund.amount_minor,'reference',ref),trim(p_reason));
  perform liveschool_internal.notify_event(item.payer,'finance_refund_settled',refund.id::text,item.id);
  return true;
end;
$$;

create function public.finance_cancel_order(p_order uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare item finance.orders; actor uuid:=auth.uid();
begin
  select * into item from finance.orders where id=p_order for update;
  if not found or nullif(trim(p_reason),'') is null or
    (not finance.allowed(actor,item.course,'offers') and (item.payer is distinct from actor or not finance.student_scope(actor,item.student)))
    then raise exception 'finance_denied' using errcode='42501'; end if;
  if item.cancelled_at is not null then return false; end if;
  if exists(select 1 from finance.claims where order_id=item.id and state in ('pending','under_review'))
    then raise exception 'finance_payment_in_review' using errcode='22023'; end if;
  update finance.orders set cancelled_at=clock_timestamp() where id=item.id;
  perform finance.log('order_cancelled',item.id,null,'true',trim(p_reason));
  return true;
end;
$$;

create function public.finance_suspend(p_order uuid,p_suspend boolean,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare item finance.orders; ent finance.entitlements;
begin
  select * into item from finance.orders where id=p_order for update;
  select * into ent from finance.entitlements where order_id=item.id for update;
  if not found or not finance.allowed(auth.uid(),item.course,'offers') or p_suspend is null or nullif(trim(p_reason),'') is null
    then raise exception 'finance_denied' using errcode='42501'; end if;
  if (ent.suspended_at is not null)=p_suspend then return false; end if;
  if ent.revoked_at is not null or ent.grace_ends_at<=clock_timestamp()
    then raise exception 'finance_invalid_suspension' using errcode='22023'; end if;
  update finance.entitlements set suspended_at=case when p_suspend then clock_timestamp() end where order_id=item.id;
  perform finance.log('subscription_suspension',item.id,to_jsonb(not p_suspend),to_jsonb(p_suspend),trim(p_reason));
  return true;
end;
$$;

create function finance.enrollment_approved()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status='active' then
    perform finance.activate(o.id) from finance.orders o where o.course=new.course_id and o.student=new.student_id
      and not exists(select 1 from finance.entitlements e where e.order_id=o.id)
      order by o.id;
  end if;
  return new;
end;
$$;
create trigger finance_approved_enrollment after insert or update of status,student_id on public.course_enrollments
for each row execute function finance.enrollment_approved();

create function finance.member_added()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform finance.activate(o.id) from finance.orders o where o.group_id=new.group_id and o.student=new.student_id
    and not exists(select 1 from finance.entitlements e where e.order_id=o.id) order by o.id;
  return new;
end;
$$;
create trigger finance_group_membership after insert on public.group_members
for each row execute function finance.member_added();

create function finance.current_state(p_order finance.orders,p_ent finance.entitlements,p_refunded numeric,p_confirmed boolean)
returns text language sql stable set search_path='' as $$
 select case
   when p_order.payable_minor>0 and p_refunded>=p_order.payable_minor then 'refunded'
   when p_ent.revoked_at is not null then 'cancelled'
   when p_ent.grace_ends_at<=statement_timestamp() and p_order.cancelled_at is not null then 'cancelled'
   when p_ent.grace_ends_at<=statement_timestamp() then 'expired'
   when p_ent.suspended_at is not null then 'suspended'
   when p_ent.starts_at>statement_timestamp() then 'scheduled'
   when p_ent.order_id is not null then 'active'
   when p_order.cancelled_at is not null then 'cancelled'
   when p_confirmed or p_order.payable_minor=0 then 'pending_academic_approval'
   else 'pending_payment' end;
$$;

create function public.finance_my_orders()
returns table(id uuid,title text,currency text,price_minor bigint,discount_minor bigint,payable_minor bigint,
  payment_state text,subscription_state text,starts_at timestamptz,ends_at timestamptz)
language sql stable security definer set search_path='' as $$
 select o.id,o.terms->>'title',o.currency,o.price_minor,o.discount_minor,o.payable_minor,
   case when o.payable_minor>0 and refunded.total>=o.payable_minor then 'fully_refunded'
     when refunded.total>0 then 'partially_refunded' else coalesce(p.state,'none') end,
   finance.current_state(o,e,refunded.total,p.state='confirmed'),e.starts_at,e.ends_at
 from finance.orders o left join finance.entitlements e on e.order_id=o.id
 left join lateral (select c.state from finance.claims c where c.order_id=o.id order by c.created_at desc,c.id limit 1) p on true
 cross join lateral (select coalesce(sum(-f.amount_minor),0) total from finance.postings f where f.order_id=o.id and kind='refund') refunded
 where o.payer=auth.uid() and finance.student_scope(auth.uid(),o.student) order by o.created_at desc,o.id;
$$;

create function public.finance_report(p_from timestamptz,p_until timestamptz)
returns table(course uuid,group_id uuid,currency text,collections text,discounts text,refunds text,
  net_collections text,teacher_liabilities text,payouts text,expenses text)
language sql stable security definer set search_path='' as $$
 select p.course,p.group_id,p.currency,
   coalesce(sum(p.amount_minor) filter(where kind='collection'),0)::text,
   coalesce(sum(p.amount_minor) filter(where kind='discount'),0)::text,
   coalesce(-sum(p.amount_minor) filter(where kind='refund'),0)::text,
   coalesce(sum(p.amount_minor) filter(where kind in ('collection','refund')),0)::text,
   coalesce(sum(p.amount_minor) filter(where kind in ('earning','earning_adjustment','payout')),0)::text,
   coalesce(-sum(p.amount_minor) filter(where kind='payout'),0)::text,
   coalesce(-sum(p.amount_minor) filter(where kind='expense'),0)::text
 from finance.postings p where p.posted_at>=p_from and p.posted_at<p_until
   and (liveschool_internal.messaging_active(auth.uid(),array['owner']) or finance.allowed(auth.uid(),p.course,'report'))
 group by p.course,p.group_id,p.currency order by p.course,p.group_id,p.currency;
$$;

revoke all on all functions in schema finance from public,anon,authenticated;
do $grants$
declare routine regprocedure;
begin
  for routine in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('finance_delegate','finance_method','finance_create_offer',
      'finance_transition_offer','finance_coupon','finance_coupon_enabled','finance_place_order','finance_submit_payment',
      'finance_review_payment','finance_settle_payment','finance_request_refund','finance_approve_refund',
      'finance_settle_refund','finance_cancel_order','finance_suspend','finance_my_orders','finance_report')
  loop
    execute format('revoke all on function %s from public,anon,authenticated',routine);
    execute format('grant execute on function %s to authenticated',routine);
  end loop;
end
$grants$;
