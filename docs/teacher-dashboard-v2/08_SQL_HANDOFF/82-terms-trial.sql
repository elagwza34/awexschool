begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $guard$ begin if not not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('approve_group_order','group_allocation_queue','review_paid_booking')) then raise exception 'Unexpected existing RPC';end if;end $guard$;
set local lock_timeout='4s';

-- Each publication freezes the term package. Prices and discounts are in piastres.
create table finance.term_packages(
 id uuid primary key default gen_random_uuid(), label text not null check(length(trim(label)) between 2 and 120),
 grade text not null, track text not null check(track in ('arabic','languages')),
 term text not null check(length(trim(term)) between 1 and 80),
 items jsonb not null, multi_discount bigint not null check(multi_discount>=0),
 term_discount bigint not null check(term_discount>=0),
 author uuid not null references public.profiles(user_id), published timestamptz not null default clock_timestamp(),
 retired timestamptz
);
create table finance.bookings(
 id uuid primary key, package uuid not null references finance.term_packages, student uuid not null references public.profiles(user_id),
 payer uuid not null references public.profiles(user_id), snapshot jsonb not null,
 accepted timestamptz not null default clock_timestamp()
);
create table finance.booking_items(
 booking uuid references finance.bookings, subject text not null, order_id uuid not null unique references finance.orders,
 primary key(booking,subject)
);
alter table finance.term_packages enable row level security;
alter table finance.bookings enable row level security;
alter table finance.booking_items enable row level security;
revoke all on finance.term_packages,finance.bookings,finance.booking_items from public,anon,authenticated;
create trigger immutable_booking before update or delete on finance.bookings for each row execute function finance.immutable();
create trigger immutable_booking_item before update or delete on finance.booking_items for each row execute function finance.immutable();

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

create or replace function public.approve_group_order(p_order uuid,p_day integer default null,p_time time default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare basket uuid; row_item record; target uuid; selected uuid;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) then raise insufficient_privilege; end if;
 select booking into basket from finance.booking_items where order_id=p_order;
 if basket is null then return finance.approve_line(p_order,p_day,p_time); end if;
 perform 1 from finance.bookings where id=basket for update;
 for row_item in select b.order_id from finance.booking_items b join finance.orders o on o.id=b.order_id
 where b.booking=basket order by o.terms->'allocation'->>'teacher',b.order_id loop
 target:=finance.approve_line(row_item.order_id,case when row_item.order_id=p_order then p_day end,case when row_item.order_id=p_order then p_time end);
 if target is null then raise exception 'booking_incomplete'; end if;
 if row_item.order_id=p_order then selected:=target; end if;
 end loop;
 return selected;
end $$;

set local lock_timeout='4s';

create or replace function public.group_allocation_queue() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('capacity',(select capacity from finance.group_defaults),'orders',coalesce((
 select jsonb_agg(jsonb_build_object('id',o.id,'booking',bi.booking,'student',p.display_name,'title',c.title,'group',g.name,
   'teacher',t.display_name,'amount',o.payable_minor::text,'day',g.weekday,'time',g.starts_at_local) order by o.created_at,o.id)
 from finance.orders o join public.profiles p on p.user_id=o.student join public.courses c on c.id=o.course
 join public.learning_groups g on g.id=o.group_id join public.profiles t on t.user_id=g.teacher_id
 left join finance.booking_items bi on bi.order_id=o.id
 where o.terms ? 'allocation' and o.cancelled_at is null
 and not exists(select from finance.group_allocations a where a.order_id=o.id)
 and (o.payable_minor=0 or exists(select from finance.claims x where x.order_id=o.id and x.state='confirmed'))
 and (bi.booking is not null or exists(select from public.course_enrollments e where e.course_id=o.course and e.student_id=o.student and e.status='active'))
 ),'[]'::jsonb)) where liveschool_internal.has_active_role(auth.uid(),array['admin']);
$$;

-- The reviewer must see and explicitly approve every order in the basket.
create function public.review_paid_booking(p_booking uuid,p_slots jsonb)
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
      or (item.payable_minor>0 and not exists(select from finance.claims c join finance.postings p on p.source=c.id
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
revoke all on function public.review_paid_booking(uuid,jsonb) from public,anon;
grant execute on function public.review_paid_booking(uuid,jsonb) to authenticated;
revoke all on function finance.approve_line(uuid,int,time) from service_role;
revoke all on finance.issued_seats,finance.term_packages,finance.bookings,finance.booking_items from public,anon,authenticated,service_role;
revoke all on function public.approve_group_order(p_order uuid, p_day integer, p_time time without time zone) from public,anon,service_role;
grant execute on function public.approve_group_order(p_order uuid, p_day integer, p_time time without time zone) to authenticated;
revoke all on function public.group_allocation_queue() from public,anon,service_role;
grant execute on function public.group_allocation_queue() to authenticated;
revoke all on function public.review_paid_booking(p_booking uuid, p_slots jsonb) from public,anon,service_role;
grant execute on function public.review_paid_booking(p_booking uuid, p_slots jsonb) to authenticated;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('approve_group_order','public.approve_group_order(p_order uuid, p_day integer, p_time time without time zone) -> uuid','authenticated'),
('group_allocation_queue','public.group_allocation_queue() -> jsonb','authenticated'),
('review_paid_booking','public.review_paid_booking(p_booking uuid, p_slots jsonb) -> boolean','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 if exists(select from unnest(array['finance.issued_seats'::regclass,'finance.term_packages'::regclass,'finance.bookings'::regclass,'finance.booking_items'::regclass]) t cross join unnest(array['authenticated','service_role','anon']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain')) then raise exception 'Private table grant or RLS mismatch';end if;
 if exists(select from finance.orders) or exists(select from finance.entitlements) or exists(select from finance.postings) or exists(select from finance.offers) then raise exception 'Reconcile live orders first';end if;
end $verify$;
rollback;
select not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('approve_group_order','group_allocation_queue','review_paid_booking')) as rolled_back;
