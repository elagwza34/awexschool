do $check$
begin
 if not has_function_privilege('authenticated','public.teacher_workspace()','execute')
 or has_function_privilege('anon','public.teacher_workspace()','execute')
 or not exists(select from pg_proc where oid='public.teacher_workspace()'::regprocedure and prosecdef
   and prosrc like '%member_count%' and prosrc like '%e.group_id,v.title%')
 then raise exception 'teacher group context check failed'; end if;
end
$check$;
