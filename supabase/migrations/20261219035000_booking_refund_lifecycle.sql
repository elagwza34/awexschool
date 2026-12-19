begin;
set local lock_timeout='4s';

-- Capture the actual insert, never infer ownership from a pre-existing seat.
create table finance.issued_seats (
 order_id uuid primary key references finance.group_allocations(order_id),
 enrolled_at timestamptz not null
);
alter table finance.issued_seats enable row level security;
revoke all on finance.issued_seats from public,anon,authenticated;
create trigger issued_seat_history before update or delete on finance.issued_seats
for each row execute function finance.immutable();

create or replace function finance.approve_line(p_order uuid,p_day integer default null,p_time time default null)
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
 or not liveschool_internal.qualified(base.teacher_id,c.grade_id,c.subject_id) then return null; end if;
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
 with issued as (
   insert into public.group_members(group_id,student_id,enrolled_at) values(target,o.student,clock_timestamp())
   on conflict(group_id,student_id) do nothing returning enrolled_at
 )
 insert into finance.issued_seats(order_id,enrolled_at) select o.id,enrolled_at from issued;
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
revoke all on function finance.approve_line(uuid,int,time) from public,anon,authenticated;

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
commit;
