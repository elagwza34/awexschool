begin read only;
do $check$
declare f regprocedure:='public.teacher_export(text,uuid,uuid,date,date)'::regprocedure;
begin
 if not has_function_privilege('authenticated',f,'execute') or has_function_privilege('anon',f,'execute') or has_function_privilege('service_role',f,'execute')
 or not (select relrowsecurity from pg_class where oid='liveschool_internal.teacher_exports'::regclass)
 or exists(select from unnest(array['authenticated','anon','service_role']) r where has_table_privilege(r,'liveschool_internal.teacher_exports','select,insert,update,delete,truncate,references,trigger,maintain'))
 or not exists(select from pg_trigger where tgrelid='liveschool_internal.teacher_exports'::regclass and tgname='immutable_export' and tgenabled='O')
 then raise exception 'Export verification failed'; end if;
end $check$;
select count(*) exports from liveschool_internal.teacher_exports;
rollback;
