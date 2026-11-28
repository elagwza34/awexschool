create function public.finance_catalog()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'students',coalesce((select jsonb_agg(jsonb_build_object('id',p.user_id,'name',p.display_name) order by p.display_name)
    from public.profiles p where finance.student_scope(auth.uid(),p.user_id)),'[]'::jsonb),
  'offers',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'title',o.title,'kind',o.kind,'price_minor',o.price_minor::text,
    'currency',o.currency,'duration_days',o.duration_days,'course_title',c.title) order by o.title,o.id)
    from finance.offers o join public.courses c on c.id=o.course where o.published_at is not null and o.retired_at is null
      and c.status='published' and o.available_from<=statement_timestamp()
      and (o.available_until is null or o.available_until>statement_timestamp())
      and liveschool_internal.messaging_active(auth.uid(),array['student','parent'])),'[]'::jsonb),
  'methods',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'kind',m.kind,'label',m.label,'instructions',m.instructions)
    order by m.label) from finance.methods m where m.enabled
      and (m.kind='cash' or exists(select 1 from finance.flags where electronic_receipts))
      and liveschool_internal.messaging_active(auth.uid(),array['student','parent'])),'[]'::jsonb)
 );
$$;

create function public.finance_staff_queue()
returns table(claim uuid,order_id uuid,title text,payment_state text,payable_minor text,method text,reference_code text,receipt_key text)
language sql stable security definer set search_path='' as $$
 select c.id,o.id,o.terms->>'title',c.state,o.payable_minor::text,m.label,
   case when rights.evidence then c.reference_code end,case when rights.evidence then c.receipt_key end
 from finance.claims c join finance.orders o on o.id=c.order_id join finance.methods m on m.id=c.method
 cross join lateral (select finance.allowed(auth.uid(),o.course,'confirm') or
   (finance.allowed(auth.uid(),o.course,'review') and liveschool_internal.messaging_active(auth.uid(),array['owner','admin'])) as evidence) rights
 where rights.evidence or finance.allowed(auth.uid(),o.course,'review')
 order by c.created_at desc,c.id limit 100;
$$;

create function public.finance_transactions(p_from timestamptz,p_until timestamptz)
returns table(id bigint,course uuid,group_id uuid,currency text,kind text,amount_minor text,posted_at timestamptz)
language sql stable security definer set search_path='' as $$
 select p.id,p.course,p.group_id,p.currency,p.kind,p.amount_minor::text,p.posted_at
 from finance.postings p where p.posted_at>=p_from and p.posted_at<p_until
 and (liveschool_internal.messaging_active(auth.uid(),array['owner']) or finance.allowed(auth.uid(),p.course,'report'))
 order by p.posted_at,p.id;
$$;

create function finance.send_expiry_notices()
returns void language sql security definer set search_path='' as $$
  select liveschool_internal.notify_event(o.payer,
    case when e.grace_ends_at<=statement_timestamp() then 'finance_expired' else 'finance_expiring' end,
    e.order_id::text,e.order_id)
  from finance.entitlements e join finance.orders o on o.id=e.order_id
  where e.revoked_at is null and e.grace_ends_at<=statement_timestamp()+interval '3 days'
    and (e.grace_ends_at>statement_timestamp() or e.grace_ends_at>statement_timestamp()-interval '1 day')
    and finance.student_scope(o.payer,e.student);
$$;
revoke all on function finance.send_expiry_notices() from public,anon,authenticated;
revoke all on function public.finance_catalog(),public.finance_staff_queue(),public.finance_transactions(timestamptz,timestamptz)
 from public,anon,authenticated;
grant execute on function public.finance_catalog(),public.finance_staff_queue(),public.finance_transactions(timestamptz,timestamptz)
 to authenticated;

create function public.finance_report_clock()
returns bigint language sql stable set search_path='' as $$
  select (extract(epoch from statement_timestamp())*1000)::bigint;
$$;
revoke all on function public.finance_report_clock() from public,anon,authenticated;
grant execute on function public.finance_report_clock() to authenticated;
