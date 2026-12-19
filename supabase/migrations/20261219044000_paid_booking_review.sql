begin;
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
commit;
