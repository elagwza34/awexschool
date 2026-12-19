begin read only;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('await_requester','public.await_requester(p_ticket uuid, p_reason text) -> boolean','authenticated'),
('configure_calendar','public.configure_calendar(p_category text, p_first integer, p_solution integer, p_days integer[], p_opens time without time zone, p_closes time without time zone, p_holidays date[]) -> boolean','authenticated'),
('configure_service','public.configure_service(p_category text, p_hours integer, p_closure integer, p_priority text) -> boolean','authenticated'),
('configure_service_levels','public.configure_service_levels(p_category text, p_warn integer, p_next integer, p_recipient uuid) -> boolean','authenticated'),
('open_service_ticket','public.open_service_ticket(p_request uuid, p_title text, p_body text, p_category text) -> uuid','authenticated'),
('resolution_available','public.resolution_available(p_ticket uuid) -> boolean','authenticated'),
('respond_resolution','public.respond_resolution(p_ticket uuid, p_confirm boolean, p_rating integer) -> boolean','authenticated'),
('review_service_assignment','public.review_service_assignment(p_ticket uuid, p_staff uuid, p_priority text, p_reason text) -> boolean','authenticated'),
('run_service_deadlines','public.run_service_deadlines() -> integer','service_role'),
('service_queue_controls','public.service_queue_controls() -> jsonb','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 if exists(select from unnest(array['liveschool_internal.support_clock'::regclass,'liveschool_internal.support_policy'::regclass,'liveschool_internal.support_log'::regclass]) t cross join unnest(array['authenticated','service_role','anon']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain')) then raise exception 'Private table grant or RLS mismatch';end if;
 if (select count(*) from public.support_requests)<>2 or (select count(*) from public.support_replies)<>2 or exists(select from liveschool_internal.support_policy) then raise exception 'Support baseline changed';end if;
end $verify$;
select 10 as checked;
rollback;
