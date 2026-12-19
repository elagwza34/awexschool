begin read only;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('decide_operation','public.decide_operation(p_id uuid, p_accept boolean, p_reply text) -> boolean','authenticated'),
('submit_operation','public.submit_operation(p_kind text, p_resource uuid, p_student uuid, p_body text, p_token uuid) -> boolean','authenticated'),
('operation_history','public.operation_history(p_view text, p_student uuid, p_resource uuid) -> jsonb','authenticated'),
('recommend_excuse','public.recommend_excuse(p_id uuid, p_note text) -> boolean','authenticated'),
('final_teacher_statement','public.final_teacher_statement() -> jsonb','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 if exists(select from unnest(array['liveschool_internal.operational_requests'::regclass,'liveschool_internal.teacher_departures'::regclass]) t cross join unnest(array['authenticated','service_role','anon']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain')) then raise exception 'Private table grant or RLS mismatch';end if;
 if (select count(*) from public.account_roles)<>30 or (select count(*) from public.session_attendance_events)<>1 or exists(select from liveschool_internal.teacher_departures) or not exists(select from pg_trigger where tgname='protect_last_admin_update' and tgenabled='O') then raise exception 'Account state changed';end if;
end $verify$;
select 5 as checked;
rollback;
