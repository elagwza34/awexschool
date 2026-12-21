begin;
set local lock_timeout='3s';
set local statement_timeout='25s';

-- No payer, claim, transfer reference, proof path or order key is disclosed to another guardian.
create function public.family_balances(p_student uuid default null,p_export boolean default false)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
  'student',o.student,'name',p.display_name,'title',o.terms->>'title','opened',o.created_at,
  'amount',o.payable_minor::text,'paid',totals.paid::text,'refunded',totals.refunded::text,
  'remaining',case when o.cancelled_at is not null then '0' else greatest(0,o.payable_minor-totals.paid)::text end,
  'cancelled',o.cancelled_at is not null,
  'exportable',liveschool_internal.scoped_buyer('finance,exports',auth.uid(),o.student),
  'schedule',case when o.cancelled_at is null then coalesce((
    select jsonb_agg(jsonb_build_object('amount',coalesce(x->>'amount',o.payable_minor::text),
      'due',x->>'due','grace',plan.grace_minutes,
      'paid',exists(select from finance.claims c join finance.postings f on f.order_id=c.order_id and f.source=c.id and f.kind='collection'
        where c.order_id=o.id and c.state='confirmed' and c.installment_no is not distinct from (x->>'seq')::int))
      order by (x->>'due')::timestamptz)
    from finance.booking_items bi join finance.subject_plans plan on plan.booking=bi.booking
    cross join lateral jsonb_array_elements(plan.schedule) x where bi.order_id=o.id and x->>'id'=o.id::text),'[]') else '[]'::jsonb end,
  'receipts',coalesce((select jsonb_agg(jsonb_build_object('reference',c.id,'date',f.posted_at,'amount',f.amount_minor::text)
    order by f.posted_at,c.id) from finance.postings f join finance.claims c on c.id=f.source
    where f.order_id=o.id and f.kind='collection' and c.state='confirmed' and c.submitted_by=auth.uid()),'[]')
 ) order by o.created_at desc,o.id),'[]')
 from finance.orders o join public.profiles p on p.user_id=o.student
 cross join lateral (select coalesce(sum(amount_minor) filter(where kind='collection'),0) paid,
    coalesce(-sum(amount_minor) filter(where kind='refund'),0) refunded
    from finance.postings where order_id=o.id) totals
 where (p_student is null or o.student=p_student) and o.student<>auth.uid()
   and liveschool_internal.scoped_buyer(case when p_export is false then 'finance' else 'finance,exports' end,auth.uid(),o.student)
$$;
revoke all on function public.family_balances(uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.family_balances(uuid,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
