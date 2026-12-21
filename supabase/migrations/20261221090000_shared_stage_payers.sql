begin;
set local lock_timeout='3s';
set local statement_timeout='25s';
-- Preserve effective signatures, grants and student checkout. Refuse unexpected definitions.
do $patch$
declare k text; body text; expected text; actual text;
begin
 for k,expected in select * from (values
 ('public.finance_approve_refund','b686b9644553a0409df2923bb99b7520'),
 ('public.finance_receipt_read_allowed','5385b294a70c2b0f49bf23cbed1d43be'),
 ('public.finance_request_refund','0003d3ad99005fa21def2035b183128d'),
 ('public.finance_settle_refund','05aa4662d14d32e6eccd2601f6b9d7d2'),
 ('public.pay_stage','4be54b774eba4b348c099a9230e8e259'),
 ('public.refund_items','204be242d66d4d510c6f9f08c8f04c15'),
 ('public.reject_refund','8df857ace303834f91e546b39a9db8b1'),
 ('finance.settle_line','ebb0abaeee53159e6464aa24e729a57c'),
 ('finance.submit_line','c3597e77595eb2a9c8dc6ca54b8fade9'),
 ('public.finance_receipt_insert_allowed','85a0d398a1910d3d83f6d0586bcff4f4')
 ) versions(name,hash) loop
  select pg_get_functiondef(oid),md5(replace(prosrc,chr(13),'')) into strict body,actual
   from pg_proc where pronamespace=split_part(k,'.',1)::regnamespace and proname=split_part(k,'.',2);
  if actual<>expected then raise exception 'definition mismatch % %',k,actual;end if;
  case k
  when 'public.pay_stage' then
   if strpos(body,$old$if not coalesce(liveschool_internal.messaging_active(actor,array['student']) and finance.student_scope(actor,actor),false)$old$)=0 then raise exception 'drift public.pay_stage';end if;
   body:=replace(body,$old$if not coalesce(liveschool_internal.messaging_active(actor,array['student']) and finance.student_scope(actor,actor),false)$old$,$new$if not exists(select from finance.orders o where o.id=p_order and liveschool_internal.scoped_buyer('payments',actor,o.student))$new$);
   if strpos(body,$old$and a.student=actor and a.payer=actor for update of a;$old$)=0 then raise exception 'drift public.pay_stage';end if;
   body:=replace(body,$old$and a.student=actor and a.payer=actor for update of a;$old$,$new$and a.student=a.payer and liveschool_internal.scoped_buyer('payments',actor,a.student) for update of a;
 if not exists(select from finance.bookings where id=b and student=actor) then
  perform 1 from public.guardian_links l join finance.bookings h on h.student=l.student_id
   where h.id=b and l.guardian_id=actor for share of l;
  if not found or not exists(select from finance.bookings where id=b and liveschool_internal.scoped_buyer('finance,payments',actor,student))
   then raise insufficient_privilege;end if;
 end if;$new$);
  when 'finance.submit_line' then
   if strpos(body,$old$where id=p_order and payer=actor for update;$old$)=0 then raise exception 'drift finance.submit_line';end if;
   body:=replace(body,$old$where id=p_order and payer=actor for update;$old$,$new$where id=p_order and (payer=actor or exists(
  select from finance.stage_intents si join finance.booking_items bi on bi.order_id=si.order_id
   join finance.bookings b on b.id=bi.booking
  where si.order_id=p_order and si.payer=actor and si.request_id=p_request and b.student=b.payer
   and liveschool_internal.scoped_buyer('finance,payments',actor,b.student))) for update;$new$);
  when 'finance.settle_line' then
   if strpos(body,$old$notify_event(item.payer,$old$)=0 then raise exception 'drift finance.settle_line';end if;
   body:=replace(body,$old$notify_event(item.payer,$old$,$new$notify_event(claim.submitted_by,$new$);
  when 'public.finance_request_refund' then
   if strpos(body,$old$item.payer is distinct from actor$old$)=0 then raise exception 'drift public.finance_request_refund';end if;
   body:=replace(body,$old$item.payer is distinct from actor$old$,$new$claim.submitted_by is distinct from actor$new$);
  when 'public.finance_approve_refund' then
   if strpos(body,$old$refund.requested_by,item.payer)$old$)=0 then raise exception 'drift public.finance_approve_refund';end if;
   body:=replace(body,$old$refund.requested_by,item.payer)$old$,$new$refund.requested_by,item.payer,claim.submitted_by)$new$);
   if strpos(body,$old$notify_event(item.payer,$old$)=0 then raise exception 'drift public.finance_approve_refund';end if;
   body:=replace(body,$old$notify_event(item.payer,$old$,$new$notify_event(claim.submitted_by,$new$);
  when 'public.finance_settle_refund' then
   if strpos(body,$old$refund.requested_by,item.payer)$old$)=0 then raise exception 'drift public.finance_settle_refund';end if;
   body:=replace(body,$old$refund.requested_by,item.payer)$old$,$new$refund.requested_by,item.payer,claim.submitted_by)$new$);
   if strpos(body,$old$notify_event(item.payer,$old$)=0 then raise exception 'drift public.finance_settle_refund';end if;
   body:=replace(body,$old$notify_event(item.payer,$old$,$new$notify_event(claim.submitted_by,$new$);
  when 'public.refund_items' then
   if strpos(body,$old$o.payer=auth.uid()$old$)=0 then raise exception 'drift public.refund_items';end if;
   body:=replace(body,$old$o.payer=auth.uid()$old$,$new$c.submitted_by=auth.uid()$new$);
   if strpos(body,$old$f.requested_by,o.payer$old$)=0 then raise exception 'drift public.refund_items';end if;
   body:=replace(body,$old$f.requested_by,o.payer$old$,$new$f.requested_by,o.payer,c.submitted_by$new$);
   if strpos(body,$old$'claim',c.id$old$)=0 then raise exception 'drift public.refund_items';end if;
   body:=replace(body,$old$'claim',c.id$old$,$new$'claim',c.id,'recipient',case when finance.allowed(auth.uid(),o.course,'refunds') and r.reserved>0 then c.submitted_by end$new$);
  when 'public.reject_refund' then
   if strpos(body,$old$(o.payer,f.requested_by)$old$)=0 then raise exception 'drift public.reject_refund';end if;
   body:=replace(body,$old$(o.payer,f.requested_by)$old$,$new$(o.payer,f.requested_by,(select submitted_by from finance.claims where id=f.claim))$new$);
  when 'public.finance_receipt_insert_allowed' then
   if strpos(body,$old$o.payer=auth.uid() and liveschool_internal.scoped_buyer$old$)=0 then raise exception 'drift public.finance_receipt_insert_allowed';end if;
   body:=replace(body,$old$o.payer=auth.uid() and liveschool_internal.scoped_buyer$old$,$new$(o.payer=auth.uid() or liveschool_internal.scoped_buyer('finance,payments',auth.uid(),o.student)) and liveschool_internal.scoped_buyer$new$);
   if strpos(body,$old$p_name=o.payer::text||'/'||o.id::text||'/receipt'$old$)=0 then raise exception 'drift public.finance_receipt_insert_allowed';end if;
   body:=replace(body,$old$p_name=o.payer::text||'/'||o.id::text||'/receipt'$old$,$new$o.payer=auth.uid() and p_name=o.payer::text||'/'||o.id::text||'/receipt'$new$);
   if strpos(body,$old$p_name=o.payer::text||'/'||o.id::text||'/receipt-'$old$)=0 then raise exception 'drift public.finance_receipt_insert_allowed';end if;
   body:=replace(body,$old$p_name=o.payer::text||'/'||o.id::text||'/receipt-'$old$,$new$st ? 'seq' and p_name=auth.uid()::text||'/'||o.id::text||'/receipt-'$new$);
  when 'public.finance_receipt_read_allowed' then
   if strpos(body,$old$select exists(select 1 from finance.orders o where$old$)=0 then raise exception 'drift public.finance_receipt_read_allowed';end if;
   body:=replace(body,$old$select exists(select 1 from finance.orders o where$old$,$new$select exists(select from finance.orders o join finance.booking_items i on i.order_id=o.id
 join finance.subject_plans pl on pl.booking=i.booking cross join lateral jsonb_array_elements(pl.schedule) st
 where st->>'id'=o.id::text and st ? 'seq' and (
  (p_name=auth.uid()::text||'/'||o.id::text||'/receipt-'||(st->>'seq')
    and liveschool_internal.scoped_buyer('finance,payments',auth.uid(),o.student))
  or exists(select from finance.claims c where c.order_id=o.id and c.receipt_key=p_name and c.installment_no=(st->>'seq')::int
    and (finance.allowed(auth.uid(),o.course,'confirm') or (finance.allowed(auth.uid(),o.course,'review')
     and liveschool_internal.messaging_active(auth.uid(),array['admin']))))))
 or exists(select 1 from finance.orders o where$new$);
  end case;
  execute body;
 end loop;
end $patch$;
create function public.family_stages() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('student',p.display_name,'title',o.terms->>'title','order',o.id,
  'seq',(s->>'seq')::int,'due',s->>'due','amount',s->>'amount','grace',pl.grace_minutes,
  'state',case when c.state='confirmed' then 'paid' when c.id is not null then 'pending'
   when exists(select from finance.stage_access where order_id=o.id and original_grace<=now())
    or exists(select from finance.claims cc join finance.refunds f on f.claim=cc.id where cc.order_id=o.id and f.rejected_at is null)
    or exists(select from finance.entitlements e where order_id=o.id and (e.revoked_at is not null or e.suspended_at is not null))
    or (not exists(select from finance.stage_access where order_id=o.id) and exists(select from finance.term_seats st
     join public.group_join_requests jr on jr.id=st.seat where st.quote=b.id and (jr.status<>'reserved' or jr.expires_at<=now()))) then 'review'
   when (s->>'seq')::int=1+(select count(*) from finance.claims pc where pc.order_id=o.id and pc.state='confirmed' and pc.installment_no<(s->>'seq')::int)
    then 'due' else 'later' end) order by (s->>'due')::timestamptz,o.id),'[]'::jsonb)
 from finance.subject_plans pl join finance.bookings b on b.id=pl.booking
 cross join lateral jsonb_array_elements(pl.schedule) s
 join finance.orders o on o.id=(s->>'id')::uuid and o.student=b.student
 join public.profiles p on p.user_id=o.student
 left join finance.claims c on c.order_id=o.id and c.installment_no=(s->>'seq')::int and c.state<>'rejected'
 where s ? 'seq' and o.cancelled_at is null and b.student=b.payer and o.student<>auth.uid()
 and liveschool_internal.scoped_buyer('finance,payments',auth.uid(),o.student)
 and not exists(select from finance.booking_items bi join finance.claims cc on cc.order_id=bi.order_id
   where bi.booking=b.id and cc.installment_no is null and cc.state<>'rejected')
$$;
revoke all on function public.family_stages() from public,anon,authenticated,service_role;
grant execute on function public.family_stages() to authenticated;
notify pgrst,'reload schema';
commit;
