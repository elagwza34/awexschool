begin read only;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('close_remedial_operations','public.close_remedial_operations(p_class uuid, p_reason text) -> boolean','authenticated'),
('publish_session_price','public.publish_session_price(p_course uuid, p_class uuid, p_minor bigint, p_days integer, p_reason text) -> uuid','authenticated'),
('book_remedial_sessions','public.book_remedial_sessions(p_class uuid, p_offer uuid, p_sessions uuid[], p_request uuid) -> uuid','authenticated'),
('remedial_booking_options','public.remedial_booking_options(p_class uuid) -> jsonb','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 if exists(select from unnest(array['academic.operational_closures'::regclass,'finance.session_prices'::regclass]) t cross join unnest(array['authenticated','service_role','anon']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain')) then raise exception 'Private table grant or RLS mismatch';end if;
 if (select md5(jsonb_agg(to_jsonb(e)-'remedial'-'phase'-'template' order by e.id)::text) from academic.exams e) is distinct from 'cae3c3a5b09ec35f0381249435ed907e' or exists(select from public.remedial_memberships) or exists(select from public.remedial_classes) then raise exception 'Exam or membership state changed';end if;if exists(select from finance.orders) or exists(select from finance.entitlements) or exists(select from finance.postings) or exists(select from finance.offers) then raise exception 'Reconcile live orders first';end if; if exists(select from finance.bookings) then raise exception 'Unexpected bookings';end if;
end $verify$;
select 4 as checked;
rollback;
