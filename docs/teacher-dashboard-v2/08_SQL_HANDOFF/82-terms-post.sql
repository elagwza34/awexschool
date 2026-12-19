begin read only;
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
select 3 as checked;
rollback;
