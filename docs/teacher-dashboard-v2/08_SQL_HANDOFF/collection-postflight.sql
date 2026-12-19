do $$
begin
 if not exists(select from pg_class where oid='finance.receipt_lines'::regclass and relrowsecurity)
 or exists(select from pg_proc p cross join unnest(array['anon','authenticated']) r
 where p.pronamespace='finance'::regnamespace and p.proname in('submit_line','review_line','settle_line')
 and has_function_privilege(r,p.oid,'execute'))
 or not has_function_privilege('authenticated','public.booking_payment_summary()','execute')
 or exists(select from finance.receipt_lines l join finance.claims c on c.id=l.claim
 join finance.orders o on o.id=c.order_id where o.payable_minor<>l.amount)
 then raise exception 'collection integrity failure';end if;
end $$;
