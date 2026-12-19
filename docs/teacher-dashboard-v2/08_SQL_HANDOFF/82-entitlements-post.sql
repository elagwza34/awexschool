begin read only;
do $verify$
begin
 if has_function_privilege('authenticated','public.finance_remedial_offer(uuid,uuid,bigint,integer,text)','execute')
 or exists(select from finance.offers) or exists(select from finance.postings)
 or exists(select from finance.entitlements) or exists(select from finance.orders)
 or not exists(select from pg_trigger where tgname='service_order_scope' and tgrelid='finance.orders'::regclass)
 or (select count(*) from public.course_enrollments)<>5
 then raise exception 'Entitlement check failed'; end if;
end $verify$;
select count(*) as orders from finance.orders;
rollback;
