begin read only;
do $verify$
declare f regprocedure:='public.selected_exam_results(uuid)'::regprocedure;
begin
 if not has_function_privilege('authenticated',f,'execute') or has_function_privilege('anon',f,'execute') or has_function_privilege('service_role',f,'execute')
 or not (select prosecdef and proargnames[1]='p_student' and pg_get_function_result(oid)=pg_get_function_result('public.exam_results()'::regprocedure) from pg_proc where oid=f)
 then raise exception 'unexpected API contract'; end if;
end $verify$;
select (select count(*) from academic.attempts) attempts,(select count(*) from public.guardian_links) links,md5(prosrc) as body,proacl from pg_proc where oid='public.selected_exam_results(uuid)'::regprocedure;
rollback;
