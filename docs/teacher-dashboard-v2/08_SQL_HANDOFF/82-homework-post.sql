begin read only;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('publish_group_homework','public.publish_group_homework(p_group uuid, p_title text, p_instructions text, p_due date, p_late boolean) -> uuid','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 
 if (select md5(jsonb_agg(to_jsonb(c)-'allow_late' order by c.id)::text) from public.course_assignments c) is distinct from '82993c109c5048852c1b51b676f47c0d' or (select count(*) from public.course_assignment_submissions)<>1 or exists(select from public.course_assignments where group_id is not null) then raise exception 'Homework state changed';end if;
end $verify$;
select 1 as checked;
rollback;
