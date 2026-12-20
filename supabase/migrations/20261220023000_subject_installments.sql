begin;
set local lock_timeout='4s';
-- Each installment is a whole priced subject. No synthetic postings or partial teacher payouts.
create table finance.subject_plans (
 booking uuid primary key references finance.bookings,
 author uuid not null references public.profiles(user_id),
 created_at timestamptz not null default clock_timestamp(),
 schedule jsonb not null,
 grace_minutes integer not null check(grace_minutes>=0)
);
alter table finance.subject_plans enable row level security;
revoke all on finance.subject_plans from public,anon,authenticated;
create trigger immutable_subject_schedule before update or delete on finance.subject_plans for each row execute function finance.immutable();

create function public.publish_subject_plan(p_booking uuid,p_schedule jsonb,p_grace integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare b finance.bookings; line record; schedule jsonb:='[]'; prior timestamptz; expiry timestamptz;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) then raise insufficient_privilege; end if;
 select * into strict b from finance.bookings where id=p_booking for update;
 if b.payer=auth.uid() or jsonb_typeof(p_schedule) is distinct from 'array' or jsonb_array_length(p_schedule)<2
 or p_grace is null or p_grace<0 then raise exception 'invalid_plan';end if;
 select min(r.expires_at) into expiry from finance.term_seats s join public.group_join_requests r on r.id=s.seat
 where s.quote=b.id and r.status='reserved';
 if expiry is null or jsonb_array_length(p_schedule)<>(select count(*) from finance.booking_items where booking=b.id)
 or jsonb_array_length(p_schedule)<>(select count(distinct (x->>'id')::uuid) from jsonb_array_elements(p_schedule) x)
 then raise exception 'invalid_items';end if;
 for line in select o.*, (x->>'due')::timestamptz due from jsonb_array_elements(p_schedule) with ordinality as j(x,pos)
 join finance.booking_items i on i.booking=b.id and i.order_id=(x->>'id')::uuid
 join finance.orders o on o.id=i.order_id order by pos for update of o loop
   if not coalesce(finance.allowed(auth.uid(),line.course,'offers'),false) then raise insufficient_privilege;end if;
   if line.cancelled_at is not null or line.payable_minor<=0 or line.due is null or line.due<=clock_timestamp()
    or line.due<=prior or line.due+make_interval(mins=>p_grace)>expiry
    or exists(select from finance.claims where order_id=line.id and state<>'rejected')
    or exists(select from finance.entitlements where order_id=line.id)
    then raise exception 'invalid_schedule';end if;
   prior:=line.due;
   schedule:=schedule||jsonb_build_object('id',line.id,'amount',line.payable_minor::text,'due',line.due);
 end loop;
 if jsonb_array_length(schedule)<>jsonb_array_length(p_schedule)
 or (select sum((x->>'amount')::bigint) from jsonb_array_elements(schedule)x) is distinct from (b.snapshot->>'total')::bigint
 then raise exception 'invalid_total';end if;
 insert into finance.subject_plans(booking,author,schedule,grace_minutes) values(b.id,auth.uid(),schedule,p_grace);
 perform finance.log('subject_plan_published',b.id,null,schedule,'Full activation after final confirmation and approval');
 return true;
end $$;

create function public.student_installments(p_admin boolean default false)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('booking',b.id,'schedule',p.schedule,'grace',p.grace_minutes,
  'expires',h.expiry,'lines',lines.data) order by b.accepted desc),'[]'::jsonb)
 from finance.bookings b left join finance.subject_plans p on p.booking=b.id
 cross join lateral (select min(r.expires_at) expiry,bool_and(r.status='reserved') open
   from finance.term_seats s join public.group_join_requests r on r.id=s.seat where s.quote=b.id) h
 cross join lateral (select jsonb_agg(jsonb_build_object('id',o.id,'title',o.terms->>'title','amount',o.payable_minor::text,
    'payment',coalesce((select state from finance.claims where order_id=o.id and state<>'rejected'),'none')) order by o.id) data,
   bool_and(o.cancelled_at is null and o.payable_minor>0) valid,
   bool_and(coalesce(finance.allowed(auth.uid(),o.course,'offers'),false)) delegated
   from finance.booking_items i join finance.orders o on o.id=i.order_id where i.booking=b.id) lines
 where lines.valid and jsonb_array_length(lines.data)>1 and
 case when p_admin then liveschool_internal.messaging_active(auth.uid(),array['admin']) and lines.delegated
   and h.open and h.expiry>now() and p.booking is null and b.payer<>auth.uid()
   and not exists(select from finance.booking_items i join finance.claims c on c.order_id=i.order_id where i.booking=b.id and c.state<>'rejected')
 else b.student=auth.uid() and b.payer=auth.uid() and finance.student_scope(auth.uid(),b.student)
   and liveschool_internal.messaging_active(auth.uid(),array['student']) and p.booking is not null end
$$;

create function public.pay_subject_installment(p_order uuid,p_method uuid,p_reference text,p_request uuid,p_receipt text default null)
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
revoke all on function public.publish_subject_plan(uuid,jsonb,integer),public.student_installments(boolean),
 public.pay_subject_installment(uuid,uuid,text,uuid,text) from public,anon;
grant execute on function public.publish_subject_plan(uuid,jsonb,integer),public.student_installments(boolean),
 public.pay_subject_installment(uuid,uuid,text,uuid,text) to authenticated;
commit;
