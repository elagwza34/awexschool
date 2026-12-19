begin;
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
commit;
