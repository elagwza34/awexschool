begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $guard$ begin if not not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('reject_refund','refund_items','booking_payment_summary')) then raise exception 'Unexpected existing RPC';end if;end $guard$;
create function finance.release_refunded_seat() returns trigger
language plpgsql security definer set search_path='' as $$
declare joined timestamptz;
begin
 if new.group_id is null or not exists(select from finance.orders o where o.id=new.order_id and o.payable_minor>0
 and o.payable_minor=(select -sum(amount_minor) from finance.postings where order_id=o.id and kind='refund'))
 then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.student::text||':'||new.group_id::text,0));
 select m.enrolled_at into joined from public.group_members m where m.student_id=new.student and m.group_id=new.group_id for update;
 if not found then return new; end if;
 if not exists(select from finance.issued_seats i join finance.group_allocations a using(order_id)
 join finance.orders o on o.id=i.order_id where o.student=new.student and a.group_id=new.group_id and i.enrolled_at=joined)
 then
   perform finance.log('refund_membership_review',new.order_id,null,to_jsonb(new.group_id),'Independent or historic membership');
   return new;
 end if;
 if exists(select from finance.entitlements e where e.student=new.student and e.group_id=new.group_id
 and e.order_id<>new.order_id and e.revoked_at is null and e.grace_ends_at>clock_timestamp()) then return new; end if;
 delete from public.group_members where student_id=new.student and group_id=new.group_id and enrolled_at=joined;
 perform finance.log('refunded_seat_released',new.order_id,to_jsonb(new.group_id),null,'Confirmed full refund');
 return new;
end $$;
revoke all on function finance.release_refunded_seat() from public,anon,authenticated;
create trigger release_refunded_seat after update of revoked_at on finance.entitlements
for each row when (old.revoked_at is null and new.revoked_at is not null) execute function finance.release_refunded_seat();

alter table finance.refunds add column rejected_at timestamptz,add column rejected_by uuid references public.profiles(user_id),
 add column rejection_reason text,add constraint refund_exclusive_decision check(rejected_at is null or
 (approved_at is null and settled_at is null and rejected_by is not null and rejection_reason is not null));

create function public.reject_refund(p_refund uuid,p_reason text) returns boolean
language plpgsql security definer set search_path='' as $$
declare f finance.refunds; o finance.orders;
begin
 select * into f from finance.refunds where id=p_refund for update;
 select x.* into o from finance.orders x join finance.claims c on c.order_id=x.id where c.id=f.claim;
 if not coalesce(finance.allowed(auth.uid(),o.course,'refunds'),false) or auth.uid() in (o.payer,f.requested_by)
 or coalesce(length(trim(p_reason)),0) not between 1 and 500 then raise insufficient_privilege; end if;
 if f.approved_at is not null or f.rejected_at is not null then return false;end if;
 update finance.refunds set rejected_at=clock_timestamp(),rejected_by=auth.uid(),rejection_reason=trim(p_reason) where id=f.id;
 perform finance.log('refund_rejected',f.id,null,to_jsonb(o.id),trim(p_reason));
 return true;
end $$;
revoke all on function public.reject_refund(uuid,text) from public,anon;
grant execute on function public.reject_refund(uuid,text) to authenticated;

create or replace function public.finance_request_refund(p_claim uuid,p_minor bigint,p_request uuid,p_reason text)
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
  if found then
    if not exists(select from finance.refunds where id=refund_key and amount_minor=p_minor and reason=trim(p_reason))
    then raise exception 'refund_request_mismatch'; end if;
    return refund_key;
  end if;
  if p_minor+(select coalesce(sum(amount_minor),0) from finance.refunds where finance.refunds.claim=p_claim and rejected_at is null)>item.payable_minor
  then raise exception 'finance_refund_exceeds_balance' using errcode='22023'; end if;
  insert into finance.refunds(claim,request_id,requested_by,amount_minor,reason)
    values(claim.id,p_request,actor,p_minor,trim(p_reason)) returning id into refund_key;
  perform finance.log('refund_requested',refund_key,null,to_jsonb(p_minor),trim(p_reason));
  return refund_key;
end;
$$;



create function public.refund_items() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
   'order_id',o.id,'claim',c.id,'title',o.terms->>'title','booking',b.booking,
   'payer',o.payer=auth.uid(),'remaining',(o.payable_minor-r.reserved)::text,'items',r.items)
   order by c.confirmed_at desc),'[]'::jsonb)
 from finance.claims c join finance.orders o on o.id=c.order_id
 left join finance.booking_items b on b.order_id=o.id
 cross join lateral (
  select coalesce(sum(f.amount_minor) filter(where f.rejected_at is null),0) reserved,
    coalesce(jsonb_agg(jsonb_build_object('id',f.id,'amount',f.amount_minor::text,
    'response',f.rejection_reason,'state',case when f.rejected_at is not null then 'rejected' when f.settled_at is not null then 'settled' when f.approved_at is not null then 'approved' else 'pending' end,
    'reason',case when finance.allowed(auth.uid(),o.course,'refunds') then f.reason end,
    'review',finance.allowed(auth.uid(),o.course,'refunds') and auth.uid() not in (f.requested_by,o.payer) and f.approved_at is null and f.rejected_at is null,
    'settle',finance.allowed(auth.uid(),o.course,'refunds') and auth.uid() not in (f.requested_by,o.payer,f.approved_by)
        and f.approved_at is not null and f.settled_at is null) order by f.id),'[]') items
  from finance.refunds f where f.claim=c.id
 ) r
 where c.state='confirmed' and c.confirmed_at is not null and
 ((o.payer=auth.uid() and finance.student_scope(auth.uid(),o.student))
 or (finance.allowed(auth.uid(),o.course,'refunds') and r.reserved>0))
$$;
revoke all on function public.refund_items() from public,anon;
grant execute on function public.refund_items() to authenticated;

create or replace function public.finance_cancel_order(p_order uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare item finance.orders; actor uuid:=auth.uid(); basket uuid; child finance.orders;
begin
  select booking into basket from finance.booking_items where order_id=p_order;
  if basket is not null then
    perform 1 from finance.bookings where id=basket for update;
    for child in select o.* from finance.orders o join finance.booking_items b on o.id=b.order_id
      where b.booking=basket order by o.id for update of o loop
      if not coalesce((child.payer=actor and finance.student_scope(actor,child.student))
        or finance.allowed(actor,child.course,'offers'),false) or nullif(trim(p_reason),'') is null
      then raise insufficient_privilege;end if;
      if exists(select from finance.claims where order_id=child.id and state in ('pending','under_review','confirmed'))
        or exists(select from finance.entitlements where order_id=child.id)
      then raise exception 'booking_payment_review_required';end if;
    end loop;
    update finance.orders o set cancelled_at=clock_timestamp() from finance.booking_items b
      where b.order_id=o.id and b.booking=basket and o.cancelled_at is null;
    if not found then return false; end if;
    perform finance.log('booking_cancelled',basket,null,'true',trim(p_reason));
    return true;
  end if;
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
set local lock_timeout='4s';
-- A receipt belongs to one head claim. Linked claims keep their own ledger sources.
create table finance.receipt_lines(
  claim uuid primary key references finance.claims(id),
  receipt uuid not null references finance.claims(id),
  booking uuid not null references finance.bookings(id),
  amount bigint not null check(amount>0)
);
create index receipt_items on finance.receipt_lines(receipt);
alter table finance.receipt_lines enable row level security;
revoke all on finance.receipt_lines from public,anon,authenticated;
create trigger immutable_receipt_lines before update or delete on finance.receipt_lines
for each row execute function finance.immutable();

create function finance.submit_line(p_order uuid,p_method uuid,p_reference text,p_request uuid,p_receipt text default null)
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
create function finance.review_line(p_claim uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare item finance.claims; scope uuid;
begin
  select * into item from finance.claims where id=p_claim for update;
  select course into scope from finance.orders where id=item.order_id;
  if not finance.allowed(auth.uid(),scope,'review')
    or not liveschool_internal.messaging_active(auth.uid(),array['admin'])
    or item.submitted_by=auth.uid() or nullif(trim(p_reason),'') is null
    then raise exception 'finance_denied' using errcode='42501'; end if;
  if item.state<>'pending' then return false; end if;
  update finance.claims set state='under_review',reviewed_by=auth.uid() where id=item.id;
  perform finance.log('payment_review',item.id,to_jsonb(item.state),'"under_review"',trim(p_reason));
  return true;
end;
$$;
create function finance.settle_line(p_claim uuid,p_confirm boolean,p_verified_minor bigint,p_reason text)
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
revoke all on function finance.submit_line(uuid,uuid,text,uuid,text),finance.review_line(uuid,text),
 finance.settle_line(uuid,boolean,bigint,text) from public,anon,authenticated;

create or replace function public.finance_submit_payment(p_order uuid,p_method uuid,p_reference text,p_request uuid,p_receipt text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare basket uuid; line finance.orders; head uuid; part uuid; previous finance.claims; due bigint:=0; total bigint;
begin
 select booking into basket from finance.booking_items where order_id=p_order;
 if basket is null then return finance.submit_line(p_order,p_method,p_reference,p_request,p_receipt);end if;
 select (snapshot->>'total')::bigint into total from finance.bookings
 where id=basket and payer=auth.uid() and finance.student_scope(auth.uid(),student) for update;
 if not found or p_request is null then raise insufficient_privilege;end if;
 select * into previous from finance.claims where submitted_by=auth.uid() and request_id=p_request;
 if found then
  if previous.order_id<>p_order or previous.method is distinct from p_method
   or previous.reference_code is distinct from upper(regexp_replace(trim(p_reference),'[[:space:]]','','g'))
   or previous.receipt_key is distinct from p_receipt then raise exception 'receipt_mismatch';end if;
  return previous.id;
 end if;
 for line in select o.* from finance.orders o join finance.booking_items b on b.order_id=o.id
   where b.booking=basket order by o.id for update of o loop
  if line.cancelled_at is not null or line.payer<>auth.uid() or line.student<>auth.uid()
    or exists(select from finance.claims c where c.order_id=line.id and c.state<>'rejected')
    or exists(select from finance.entitlements e where e.order_id=line.id) then raise exception 'payment_reconciliation_required';end if;
  if line.payable_minor=0 then continue;end if;
  if head is null then
    if p_order<>line.id then raise exception 'use_booking_head';end if;
    head:=finance.submit_line(p_order,p_method,p_reference,p_request,p_receipt);
    part:=head;
  else
    insert into finance.claims(request_id,order_id,submitted_by,reference_code)
      values(gen_random_uuid(),line.id,auth.uid(),head::text) returning id into part;
  end if;
  insert into finance.receipt_lines values(part,head,basket,line.payable_minor);
  due:=due+line.payable_minor;
 end loop;
 if head is null or due is distinct from total then raise exception 'receipt_total_mismatch';end if;
 perform finance.log('booking_payment_submitted',basket,null,to_jsonb(head),'One receipt for all items');
 return head;
end $$;

create or replace function public.finance_review_payment(p_claim uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare head uuid; part uuid; changed boolean:=false;
begin
 select receipt into head from finance.receipt_lines where claim=p_claim;
 if not found then return finance.review_line(p_claim,p_reason);end if;
 if head<>p_claim then raise insufficient_privilege;end if;
 for part in select claim from finance.receipt_lines where receipt=head order by claim loop
  if finance.review_line(part,p_reason) then changed:=true;end if;
 end loop;
 return changed;
end $$;

create or replace function public.finance_settle_payment(p_claim uuid,p_confirm boolean,p_verified_minor bigint,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare head uuid; part record; changed boolean:=false;
begin
 select receipt into head from finance.receipt_lines where claim=p_claim;
 if not found then return finance.settle_line(p_claim,p_confirm,p_verified_minor,p_reason);end if;
 if head<>p_claim or not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) then raise insufficient_privilege;end if;
 if p_confirm and p_verified_minor is distinct from (select sum(amount) from finance.receipt_lines where receipt=head)
 then raise exception 'receipt_total_mismatch' using errcode='22023';end if;
 for part in select claim,amount from finance.receipt_lines where receipt=head order by claim loop
   if finance.settle_line(part.claim,p_confirm,part.amount,p_reason) then changed:=true;end if;
 end loop;
 return changed;
end $$;

create function public.booking_payment_summary()
returns table(order_id uuid,booking uuid,first_paid_item uuid,total_minor text,items bigint)
language sql stable security definer set search_path='' as $$
 select o.id,b.id,first_value(o.id) over(partition by b.id order by (o.payable_minor=0),o.id),
  b.snapshot->>'total',count(*) over(partition by b.id)
 from finance.bookings b join finance.booking_items i on i.booking=b.id join finance.orders o on o.id=i.order_id
 where b.payer=auth.uid() and finance.student_scope(auth.uid(),b.student)
$$;
revoke all on function public.booking_payment_summary() from public,anon;
grant execute on function public.booking_payment_summary() to authenticated;

create or replace function public.finance_staff_queue()
returns table(claim uuid,order_id uuid,title text,payment_state text,payable_minor text,method text,reference_code text,receipt_key text)
language sql stable security definer set search_path='' as $$
 select c.id,o.id,case when parts.n>1 then 'حجز موحد · '||parts.n::text||' مواد' else o.terms->>'title' end,
 c.state,coalesce(parts.total,o.payable_minor)::text,m.label,
 case when rights.evidence then c.reference_code end,case when rights.evidence then c.receipt_key end
 from finance.claims c join finance.orders o on o.id=c.order_id join finance.methods m on m.id=c.method
 cross join lateral (select sum(l.amount) total,count(*) n,
   bool_and(coalesce(finance.allowed(auth.uid(),x.course,'review'),false)) reviewer,
   bool_and(coalesce(finance.allowed(auth.uid(),x.course,'confirm'),false)) confirmer
   from finance.receipt_lines l join finance.claims y on y.id=l.claim join finance.orders x on x.id=y.order_id
   where l.receipt=c.id) parts
 cross join lateral (select coalesce(parts.confirmer,finance.allowed(auth.uid(),o.course,'confirm')) or
   (coalesce(parts.reviewer,finance.allowed(auth.uid(),o.course,'review')) and liveschool_internal.messaging_active(auth.uid(),array['admin'])) evidence) rights
 where rights.evidence or coalesce(parts.reviewer,finance.allowed(auth.uid(),o.course,'review'))
 order by c.created_at desc,c.id limit 100
$$;
revoke all on function finance.submit_line(uuid,uuid,text,uuid,text),finance.review_line(uuid,text),finance.settle_line(uuid,boolean,bigint,text),finance.release_refunded_seat() from service_role;
revoke all on finance.receipt_lines from public,anon,authenticated,service_role;
revoke all on function public.reject_refund(p_refund uuid, p_reason text) from public,anon,service_role;
grant execute on function public.reject_refund(p_refund uuid, p_reason text) to authenticated;
revoke all on function public.refund_items() from public,anon,service_role;
grant execute on function public.refund_items() to authenticated;
revoke all on function public.booking_payment_summary() from public,anon,service_role;
grant execute on function public.booking_payment_summary() to authenticated;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('reject_refund','public.reject_refund(p_refund uuid, p_reason text) -> boolean','authenticated'),
('refund_items','public.refund_items() -> jsonb','authenticated'),
('booking_payment_summary','public.booking_payment_summary() -> TABLE(order_id uuid, booking uuid, first_paid_item uuid, total_minor text, items bigint)','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 if exists(select from unnest(array['finance.receipt_lines'::regclass]) t cross join unnest(array['authenticated','service_role','anon']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain')) then raise exception 'Private table grant or RLS mismatch';end if;
 if exists(select from finance.orders) or exists(select from finance.entitlements) or exists(select from finance.postings) or exists(select from finance.offers) then raise exception 'Reconcile live orders first';end if; if exists(select from finance.refunds) or exists(select from finance.claims) then raise exception 'Reconcile claims';end if;
end $verify$;
rollback;
select not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('reject_refund','refund_items','booking_payment_summary')) as rolled_back;
