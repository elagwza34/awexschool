begin;
set local lock_timeout='4s';
set local statement_timeout='30s';
-- Replace the old index only after equivalent protection for ordinary claims exists.
lock table finance.claims in access exclusive mode;
alter table finance.claims add column installment_no integer check(installment_no>0),
 add column installment_minor bigint check(installment_minor>0),
 add constraint installment_pair check((installment_no is null)=(installment_minor is null));
create unique index finance_payment_obligation on finance.claims(order_id,coalesce(installment_no,0))
 where state in ('pending','under_review','confirmed');
drop index finance.finance_one_pending_payment;

create table finance.stage_choices(
 booking uuid primary key references finance.subject_plans,
 selected_at timestamptz not null default clock_timestamp()
);
create table finance.stage_access(
 order_id uuid primary key references finance.orders,
 original_end timestamptz not null,
 original_grace timestamptz not null
);
alter table finance.stage_choices enable row level security;
alter table finance.stage_access enable row level security;
revoke all on finance.stage_choices,finance.stage_access from public,anon,authenticated;

-- All amounts are integer piastres. Access starts only when every subject has
-- reached its configured threshold and a separate administrator approves.
create function public.publish_staged_plan(p_booking uuid,p_schedule jsonb,p_grace integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare b finance.bookings; o finance.orders; x record; expiry timestamptz; total numeric:=0;
 schedule jsonb:='[]'; n integer; unlocked boolean; prior timestamptz; subtotal numeric;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) then raise insufficient_privilege;end if;
 select * into strict b from finance.bookings where id=p_booking and payer<>auth.uid() for update;
 if p_grace is null or p_grace<0 or jsonb_typeof(p_schedule) is distinct from 'array'
 then raise exception 'invalid_plan';end if;
 select min(r.expires_at) into expiry from finance.term_seats s join public.group_join_requests r on r.id=s.seat
 where s.quote=p_booking having bool_and(r.status='reserved') and count(*)=jsonb_array_length(b.snapshot->'lines');
 if expiry is null or expiry<=clock_timestamp() then raise exception 'invalid_hold';end if;
 for o in select ord.* from finance.orders ord join finance.booking_items bi on bi.order_id=ord.id
 where bi.booking=b.id order by ord.id for update of ord loop
   if not coalesce(finance.allowed(auth.uid(),o.course,'offers'),false) then raise insufficient_privilege; end if;
   if o.cancelled_at is not null or o.payable_minor<=0 or o.student<>b.student
    or exists(select from finance.claims where order_id=o.id and state<>'rejected')
    or exists(select from finance.entitlements where order_id=o.id)
    then raise exception 'invalid_order'; end if;
   prior:=null; unlocked:=false; subtotal:=0; n:=0;
   for x in select * from jsonb_to_recordset(p_schedule) p(id uuid,amount bigint,due timestamptz,opens boolean)
    where p.id=o.id order by p.due loop
     n:=n+1;
     if x.amount is null or x.amount<=0 or x.due is null or not isfinite(x.due) or x.due<=clock_timestamp()
      or x.due<=prior or (not unlocked and x.due+make_interval(mins=>p_grace)>expiry)
      or x.opens is null or (unlocked and not x.opens)
      then raise exception 'invalid_schedule'; end if;
     unlocked:=x.opens; prior:=x.due; subtotal:=subtotal+x.amount;
     schedule:=schedule||jsonb_build_object('id',o.id,'seq',n,'amount',x.amount::text,'due',x.due,'opens',unlocked);
   end loop;
   if not unlocked or subtotal<>o.payable_minor then raise exception 'invalid_subject_total';end if;
   total:=total+subtotal;
 end loop;
 if jsonb_array_length(schedule)<>jsonb_array_length(p_schedule) or total<=0 or total<>(b.snapshot->>'total')::bigint
 then raise exception 'invalid_total';end if;
 insert into finance.subject_plans(booking,author,schedule,grace_minutes) values(b.id,auth.uid(),schedule,p_grace);
 perform finance.log('stage_plan',b.id,null,schedule,'Subject obligations and access thresholds');
 return true;
end $$;

create function finance.stage_ready(p_order uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from finance.booking_items i join finance.stage_choices ch on ch.booking=i.booking
 join finance.subject_plans p on p.booking=i.booking cross join lateral jsonb_array_elements(p.schedule) x
 join finance.claims c on c.order_id=(x->>'id')::uuid and c.installment_no=(x->>'seq')::int and c.state='confirmed'
 join finance.postings z on z.source=c.id and z.order_id=c.order_id and z.kind='collection' and z.amount_minor=(x->>'amount')::bigint
 where i.order_id=p_order and c.order_id=p_order and (x->>'opens')::boolean)
$$;

create function finance.stage_deadline(p_order uuid) returns timestamptz language sql stable security definer set search_path='' as $$
 select min((x->>'due')::timestamptz+make_interval(mins=>p.grace_minutes))
 from finance.booking_items i join finance.stage_choices ch on ch.booking=i.booking
 join finance.subject_plans p on p.booking=i.booking cross join lateral jsonb_array_elements(p.schedule) x
 where i.order_id=p_order and (x->>'id')::uuid=p_order
 and not exists(select from finance.claims c where c.order_id=p_order and c.installment_no=(x->>'seq')::int and c.state='confirmed')
$$;

create function finance.limit_stage_access() returns trigger language plpgsql security definer set search_path='' as $$
declare cutoff timestamptz;
begin
 if exists(select from finance.stage_choices ch join finance.booking_items i on i.booking=ch.booking where i.order_id=new.order_id) then
   if not finance.stage_ready(new.order_id) then raise exception 'stage_not_ready';end if;
   cutoff:=finance.stage_deadline(new.order_id);
   if cutoff<=new.starts_at then raise exception 'stage_overdue';end if;
   insert into finance.stage_access values(new.order_id,new.ends_at,new.grace_ends_at);
   new.ends_at:=least(new.ends_at,cutoff);
   new.grace_ends_at:=least(new.grace_ends_at,cutoff);
 end if;
 return new;
end $$;
create trigger limit_stage_access before insert on finance.entitlements for each row execute function finance.limit_stage_access();

create function finance.restore_stage_access() returns trigger language plpgsql security definer set search_path='' as $$
declare cutoff timestamptz;
begin
 if not exists(select from finance.stage_access where order_id=new.order_id) then return new; end if;
 cutoff:=finance.stage_deadline(new.order_id);
 update finance.entitlements e set ends_at=least(s.original_end,cutoff),grace_ends_at=least(s.original_grace,cutoff)
 from finance.stage_access s where e.order_id=new.order_id and e.order_id=s.order_id
 and e.revoked_at is null and e.suspended_at is null and s.original_grace>now()
 and liveschool_internal.messaging_active(e.student,array['student'])
 and exists(select from public.group_members m where m.group_id=e.group_id and m.student_id=e.student)
 and not exists(select from finance.refunds r join finance.claims c on c.id=r.claim where c.order_id=e.order_id and r.rejected_at is null);
 return new;
end $$;
create trigger restore_stage_access after insert on finance.postings for each row when(new.kind='collection') execute function finance.restore_stage_access();
revoke all on function finance.stage_ready(uuid),finance.stage_deadline(uuid),finance.limit_stage_access(),finance.restore_stage_access() from public,anon,authenticated;
revoke all on function public.publish_staged_plan(uuid,jsonb,integer) from public,anon;
grant execute on function public.publish_staged_plan(uuid,jsonb,integer) to authenticated;

create table finance.stage_intents(
 payer uuid references public.profiles(user_id), request_id uuid, order_id uuid references finance.orders,
 seq int not null, amount bigint not null, primary key(payer,request_id)
);
alter table finance.stage_intents enable row level security;
revoke all on finance.stage_intents from public,anon,authenticated;

create function finance.identify_stage() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from finance.stage_choices ch join finance.booking_items i on i.booking=ch.booking where i.order_id=new.order_id) then
   select seq,amount into strict new.installment_no,new.installment_minor from finance.stage_intents
     where payer=new.submitted_by and request_id=new.request_id and order_id=new.order_id;
   if new.receipt_key is not null and new.receipt_key<>new.submitted_by::text||'/'||new.order_id::text||'/receipt-'||new.installment_no::text
   then raise exception 'stage_receipt_mismatch';end if;
 elsif new.receipt_key is not null and new.receipt_key like '%/receipt-%' then raise exception 'stage_receipt_mismatch';
 end if;
 return new;
end $$;
revoke all on function finance.identify_stage() from public,anon,authenticated;
create trigger bind_stage before insert on finance.claims for each row execute function finance.identify_stage();

create function public.pay_stage(p_order uuid,p_seq integer,p_method uuid,p_reference text,p_request uuid,p_receipt text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare b uuid; stage jsonb; prev finance.claims; k uuid; actor uuid:=auth.uid();
begin
 if not coalesce(liveschool_internal.messaging_active(actor,array['student']) and finance.student_scope(actor,actor),false)
 then raise insufficient_privilege;end if;
 select a.id into strict b from finance.bookings a join finance.booking_items i on i.booking=a.id
 where i.order_id=p_order and a.student=actor and a.payer=actor for update of a;
 select x into strict stage from finance.subject_plans p cross join lateral jsonb_array_elements(p.schedule)x
 where p.booking=b and (x->>'id')::uuid=p_order and (x->>'seq')::integer=p_seq;
 select * into prev from finance.claims where submitted_by=actor and request_id=p_request;
 if found then
   if prev.order_id<>p_order or prev.installment_no is distinct from p_seq or prev.method is distinct from p_method
    or prev.receipt_key is distinct from p_receipt or prev.reference_code is distinct from upper(regexp_replace(trim(p_reference),'[[:space:]]','','g'))
   then raise exception 'receipt_mismatch'; end if;
   return prev.id;
 end if;
 if exists(select from finance.booking_items i join finance.claims c on c.order_id=i.order_id
   where i.booking=b and c.installment_no is null and c.state<>'rejected')
   or exists(select from finance.claims c join finance.refunds f on f.claim=c.id where c.order_id=p_order and f.rejected_at is null)
   or (select count(*) from finance.claims c join finance.postings z on z.source=c.id and z.order_id=p_order
     and z.kind='collection' and z.amount_minor=c.installment_minor where c.order_id=p_order and c.state='confirmed' and c.installment_no<p_seq)<>p_seq-1
 then raise exception 'previous_payment_required';end if;
 if exists(select from finance.entitlements where order_id=p_order and (revoked_at is not null or suspended_at is not null))
 or exists(select from finance.stage_access where order_id=p_order and original_grace<=clock_timestamp())
 then raise exception 'service_review_required';end if;
 insert into finance.stage_choices(booking) values(b) on conflict do nothing;
 insert into finance.stage_intents values(actor,p_request,p_order,p_seq,(stage->>'amount')::bigint);
 k:=finance.submit_line(p_order,p_method,p_reference,p_request,p_receipt);
 perform finance.log('stage_submitted',k,null,stage,'Student selected staged collection');
 return k;
end $$;
revoke all on function public.pay_stage(uuid,integer,uuid,text,uuid,text) from public,anon;
grant execute on function public.pay_stage(uuid,integer,uuid,text,uuid,text) to authenticated;

do $$ begin if (select md5(prosrc) from pg_proc where pronamespace='finance'::regnamespace and proname='check_term_payment') is distinct from '2a1906f7c413766ad1155e7c8ef1bd85' then raise exception 'definition drift: finance.check_term_payment';end if;end $$;
create or replace function finance.check_term_payment() returns trigger language plpgsql security definer set search_path='' as $$
declare k uuid;
begin
 select booking into k from finance.booking_items where order_id=new.order_id;
 if new.installment_no is not null and exists(select from finance.stage_access where order_id=new.order_id) then return new;end if;
 if exists(select from finance.term_seats where quote=k) then
   perform 1 from finance.term_seats s join public.group_join_requests r on r.id=s.seat
     where s.quote=k order by r.id for update of r;
   if exists(select from finance.term_seats s join public.group_join_requests r on r.id=s.seat
     where s.quote=k and (r.status<>'reserved' or r.expires_at<=clock_timestamp()))
   then raise exception 'seat_expired'; end if;
 end if;
 return new;
end $$;

do $$ begin if (select md5(prosrc) from pg_proc where pronamespace='finance'::regnamespace and proname='settle_line') is distinct from 'c24d0af11631d7deffa7801dda0fac4e' then raise exception 'definition drift: finance.settle_line';end if;end $$;
create or replace function finance.settle_line(p_claim uuid,p_confirm boolean,p_verified_minor bigint,p_reason text)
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
    or (p_confirm and p_verified_minor is distinct from coalesce(claim.installment_minor,item.payable_minor))
    then raise exception 'finance_invalid_confirmation' using errcode='22023'; end if;

  update finance.claims set state=new_state,confirmed_by=actor,
    confirmed_at=case when p_confirm then clock_timestamp() end where id=claim.id;
  if p_confirm then
    insert into finance.postings(course,group_id,currency,kind,amount_minor,order_id,source,actor)
      values(item.course,item.group_id,item.currency,'collection',coalesce(claim.installment_minor,item.payable_minor),item.id,claim.id,actor);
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

do $$ begin if (select md5(prosrc) from pg_proc where pronamespace='public'::regnamespace and proname='finance_staff_queue') is distinct from '7f165fa6b2dd534dcd82aec5f3f44d02' then raise exception 'definition drift: public.finance_staff_queue';end if;end $$;
create or replace function public.finance_staff_queue()
returns table(claim uuid,order_id uuid,title text,payment_state text,payable_minor text,method text,reference_code text,receipt_key text)
language sql stable security definer set search_path='' as $$
 select c.id,o.id,case when parts.n>1 then 'حجز موحد · '||parts.n::text||' مواد' else o.terms->>'title' end,
 c.state,coalesce(parts.total,c.installment_minor,o.payable_minor)::text,m.label,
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

do $$ begin if (select md5(prosrc) from pg_proc where pronamespace='public'::regnamespace and proname='review_paid_booking') is distinct from 'f6970235b51d25cd75fd3e5f39681964' then raise exception 'definition drift: public.review_paid_booking';end if;end $$;
create or replace function public.review_paid_booking(p_booking uuid,p_slots jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); basket finance.bookings; item finance.orders; slot jsonb;
 student_name text; prior public.course_enrollments; day_no integer; slot_time time; changed boolean:=false;
begin
 if not coalesce(liveschool_internal.messaging_active(actor,array['admin']),false) then raise insufficient_privilege; end if;
 select * into basket from finance.bookings where id=p_booking for update;
 if not found or basket.payer<>basket.student or actor in (basket.student,basket.payer)
    or not coalesce(finance.student_scope(basket.student,basket.student),false)
    or not coalesce(liveschool_internal.messaging_active(basket.student,array['student']),false)
 then raise insufficient_privilege; end if;
 if jsonb_typeof(p_slots) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_slots))<>jsonb_array_length(basket.snapshot->'lines')
    or (select count(*) from finance.booking_items where booking=p_booking)<>jsonb_array_length(basket.snapshot->'lines')
 then raise invalid_parameter_value;end if;
 select display_name into student_name from public.profiles where user_id=basket.student;
 for item in select o.* from finance.booking_items bi join finance.orders o on o.id=bi.order_id
   where bi.booking=p_booking order by o.terms->'allocation'->>'teacher',o.id for update of o
 loop
   slot:=p_slots->item.id::text;
   if jsonb_typeof(slot) is distinct from 'object' then raise invalid_parameter_value;end if;
   day_no:=null;slot_time:=null;
   if slot<>'{}'::jsonb then
     if not coalesce(slot->>'day' ~ '^[1-7]$' and slot->>'time' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$',false)
     then raise invalid_parameter_value;end if;
     day_no:=(slot->>'day')::integer;slot_time:=(slot->>'time')::time;
   end if;
   -- Serialize the eligibility decision with a refund reservation on this claim.
   perform 1 from finance.claims where order_id=item.id and state='confirmed' for update;
   if item.student<>basket.student or item.payer<>basket.payer or item.cancelled_at is not null
      or item.terms->>'booking' is distinct from basket.id::text
      or (item.payable_minor>0 and not finance.stage_ready(item.id) and not exists(select from finance.claims c join finance.postings p on p.source=c.id
           where c.order_id=item.id and c.state='confirmed' and p.kind='collection' and p.order_id=item.id
           and p.amount_minor=item.payable_minor))
      or exists(select from finance.claims c join finance.refunds r on r.claim=c.id
          where c.order_id=item.id and r.rejected_at is null)
   then raise exception 'payment_reconciliation_required'; end if;
   if exists(select from finance.group_allocations where order_id=item.id) then continue; end if;
   select * into prior from public.course_enrollments
    where course_id=item.course and requester_id=basket.student for update;
   if found then
     if prior.student_id is distinct from basket.student or prior.status not in ('active','pending')
     then raise exception 'enrollment_review_required'; end if;
   else
     insert into public.course_enrollments(course_id,student_id,requester_id,learner_name,status)
     values(item.course,basket.student,basket.student,student_name,'pending');
   end if;
   update public.course_enrollments set status='active',reviewed_by=actor,reviewed_at=clock_timestamp()
    where course_id=item.course and student_id=basket.student and requester_id=basket.student and status='pending';
   if finance.approve_line(item.id,day_no,slot_time) is null then raise exception 'booking_incomplete';end if;
   changed:=true;
 end loop;
 if changed then perform finance.log('paid_booking_review',basket.id,null,p_slots,'Administrator verified student and courses');end if;
 return true;
end $$;

do $$ begin if (select md5(prosrc) from pg_proc where pronamespace='public'::regnamespace and proname='finance_request_refund') is distinct from '0de04ce31dddf975e1b9fd08b9a82f35' then raise exception 'definition drift: public.finance_request_refund';end if;end $$;
create or replace function public.finance_request_refund(p_claim uuid,p_minor bigint,p_request uuid,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $$
declare claim finance.claims; item finance.orders; actor uuid:=auth.uid(); refund_key uuid;
begin
  select * into claim from finance.claims where id=p_claim and state='confirmed' for update;
  select * into item from finance.orders where id=claim.order_id;
  if item.id is null or (not finance.allowed(actor,item.course,'refunds') and
    (item.payer is distinct from actor or not finance.student_scope(actor,item.student)))
    or p_request is null or p_minor is null or p_minor not between 1 and coalesce(claim.installment_minor,item.payable_minor) or nullif(trim(p_reason),'') is null
    then raise exception 'finance_denied' using errcode='42501'; end if;
  select r.id into refund_key from finance.refunds r where r.requested_by=actor and r.request_id=p_request and r.claim=p_claim;
  if found then
    if not exists(select from finance.refunds where id=refund_key and amount_minor=p_minor and reason=trim(p_reason))
    then raise exception 'refund_request_mismatch'; end if;
    return refund_key;
  end if;
  if p_minor+(select coalesce(sum(amount_minor),0) from finance.refunds where finance.refunds.claim=p_claim and rejected_at is null)>coalesce(claim.installment_minor,item.payable_minor)
  then raise exception 'finance_refund_exceeds_balance' using errcode='22023'; end if;
  insert into finance.refunds(claim,request_id,requested_by,amount_minor,reason)
    values(claim.id,p_request,actor,p_minor,trim(p_reason)) returning id into refund_key;
  perform finance.log('refund_requested',refund_key,null,to_jsonb(p_minor),trim(p_reason));
  return refund_key;
end;
$$;

do $$ begin if (select md5(prosrc) from pg_proc where pronamespace='public'::regnamespace and proname='refund_items') is distinct from '384a53d577c8a5049715ff3ec7a53c3b' then raise exception 'definition drift: public.refund_items';end if;end $$;
create or replace function public.refund_items() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
   'order_id',o.id,'claim',c.id,'title',o.terms->>'title','booking',b.booking,
   'payer',o.payer=auth.uid(),'remaining',(coalesce(c.installment_minor,o.payable_minor)-r.reserved)::text,'items',r.items)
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

do $$ begin if (select md5(prosrc) from pg_proc where pronamespace='public'::regnamespace and proname='pay_subject_installment') is distinct from '7ac6f0e74902308e8a711126b7fea87b' then raise exception 'definition drift: public.pay_subject_installment';end if;end $$;
create or replace function public.pay_subject_installment(p_order uuid,p_method uuid,p_reference text,p_request uuid,p_receipt text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare b uuid; plan finance.subject_plans; x jsonb; prev finance.claims; k uuid;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['student']) and finance.student_scope(auth.uid(),auth.uid()),false)
 then raise insufficient_privilege; end if;
 select a.id into strict b from finance.bookings a join finance.booking_items i on i.booking=a.id
 where i.order_id=p_order and a.student=auth.uid() and a.payer=auth.uid() for update of a;
 select * into strict plan from finance.subject_plans where booking=b;
 select * into prev from finance.claims where submitted_by=auth.uid() and request_id=p_request;
 if found then
   if prev.order_id<>p_order or prev.method is distinct from p_method or prev.receipt_key is distinct from p_receipt
    or prev.reference_code is distinct from upper(regexp_replace(trim(p_reference),'[[:space:]]','','g'))
    then raise exception 'receipt_mismatch'; end if;
   return prev.id;
 end if;
 if plan.schedule->0 ? 'seq' then raise exception 'use_staged_payment';end if;
 for x in select value from jsonb_array_elements(plan.schedule) loop
   if (x->>'id')::uuid=p_order then
     if (x->>'due')::timestamptz+make_interval(mins=>plan.grace_minutes)<=clock_timestamp()
       then raise exception 'installment_expired';end if;
     if not exists(select from finance.orders where id=p_order and payable_minor=(x->>'amount')::bigint and cancelled_at is null)
       then raise exception 'installment_changed'; end if;
     k:=finance.submit_line(p_order,p_method,p_reference,p_request,p_receipt);
     perform finance.log('subject_installment',k,null,x,'Student selected per-subject payment');
     return k;
   end if;
   if not exists(select from finance.claims c join finance.postings z on z.source=c.id and z.kind='collection'
     where c.order_id=(x->>'id')::uuid and c.state='confirmed' and z.amount_minor=(x->>'amount')::bigint
     and not exists(select from finance.refunds f where f.claim=c.id and f.rejected_at is null))
   then raise exception 'previous_payment_required';end if;
 end loop;
 raise exception 'unknown_installment';
end $$;

do $$ begin if (select md5(prosrc) from pg_proc where pronamespace='public'::regnamespace and proname='student_installments') is distinct from '96d0c23a9464d9b06bd4052b6a4083d6' then raise exception 'definition drift: public.student_installments';end if;end $$;
create or replace function public.student_installments(p_admin boolean default false)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('booking',b.id,'schedule',case when p.schedule->0 ? 'seq' then (select jsonb_agg(x||jsonb_build_object('payment',coalesce((select c.state from finance.claims c where c.order_id=(x->>'id')::uuid and c.installment_no=(x->>'seq')::int and c.state<>'rejected'),'none')) order by pos) from jsonb_array_elements(p.schedule) with ordinality j(x,pos)) else p.schedule end,'grace',p.grace_minutes,
  'expires',h.expiry,'lines',lines.data) order by b.accepted desc),'[]'::jsonb)
 from finance.bookings b left join finance.subject_plans p on p.booking=b.id
 cross join lateral (select min(r.expires_at) expiry,bool_and(r.status='reserved') open
   from finance.term_seats s join public.group_join_requests r on r.id=s.seat where s.quote=b.id) h
 cross join lateral (select jsonb_agg(jsonb_build_object('id',o.id,'title',o.terms->>'title','amount',o.payable_minor::text,
    'payment',coalesce((select state from finance.claims where order_id=o.id and state<>'rejected' order by created_at desc limit 1),'none')) order by o.id) data,
   bool_and(o.cancelled_at is null and o.payable_minor>0) valid,
   bool_and(coalesce(finance.allowed(auth.uid(),o.course,'offers'),false)) delegated
   from finance.booking_items i join finance.orders o on o.id=i.order_id where i.booking=b.id) lines
 where lines.valid and jsonb_array_length(lines.data)>=1 and
 case when p_admin then liveschool_internal.messaging_active(auth.uid(),array['admin']) and lines.delegated
   and h.open and h.expiry>now() and p.booking is null and b.payer<>auth.uid()
   and not exists(select from finance.booking_items i join finance.claims c on c.order_id=i.order_id where i.booking=b.id and c.state<>'rejected')
 else b.student=auth.uid() and b.payer=auth.uid() and finance.student_scope(auth.uid(),b.student)
   and liveschool_internal.messaging_active(auth.uid(),array['student']) and p.booking is not null and not (p.schedule->0 ? 'seq' and exists(select from finance.claims c join finance.booking_items bi on bi.order_id=c.order_id where bi.booking=b.id and c.installment_no is null and c.state<>'rejected')) end
$$;

create or replace function public.finance_receipt_insert_allowed(p_name text)
returns boolean language plpgsql volatile security definer set search_path='' as $$
begin
  if not exists(select 1 from finance.flags where electronic_receipts)
    or not exists(select 1 from finance.orders o where o.payer=auth.uid() and finance.student_scope(auth.uid(),o.student)
      and o.cancelled_at is null and o.payable_minor>0 and (p_name=o.payer::text||'/'||o.id::text||'/receipt' or exists(
       select from finance.booking_items i join finance.subject_plans pl on pl.booking=i.booking
       cross join lateral jsonb_array_elements(pl.schedule) st where i.order_id=o.id and st->>'id'=o.id::text
       and p_name=o.payer::text||'/'||o.id::text||'/receipt-'||(st->>'seq'))))
  then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('finance.receipts.capacity',0));
  return (select count(*) from storage.objects where bucket_id='finance-receipts')<256;
end;
$$;

create or replace function public.finance_receipt_read_allowed(p_name text)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from finance.orders o where (p_name=o.payer::text||'/'||o.id::text||'/receipt' or exists(
       select from finance.booking_items i join finance.subject_plans pl on pl.booking=i.booking
       cross join lateral jsonb_array_elements(pl.schedule) st where i.order_id=o.id and st->>'id'=o.id::text
       and p_name=o.payer::text||'/'||o.id::text||'/receipt-'||(st->>'seq')))
   and ((o.payer=auth.uid() and finance.student_scope(auth.uid(),o.student))
     or (exists(select 1 from finance.claims c where c.order_id=o.id and c.receipt_key=p_name)
       and (finance.allowed(auth.uid(),o.course,'confirm')
         or (finance.allowed(auth.uid(),o.course,'review') and liveschool_internal.messaging_active(auth.uid(),array['admin']))))));
$$;


commit;
