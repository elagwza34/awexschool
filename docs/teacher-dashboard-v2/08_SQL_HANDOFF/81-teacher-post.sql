begin read only;
do $verify$
declare f regprocedure;
begin
 foreach f in array array['public.teacher_hours(uuid)'::regprocedure,'public.change_teacher_hours(int,int,int,uuid)'::regprocedure,'public.teacher_homework_responses(uuid)'::regprocedure] loop
  if not has_function_privilege('authenticated',f,'execute') or has_function_privilege('anon',f,'execute') or has_function_privilege('service_role',f,'execute') or not (select prosecdef from pg_proc where oid=f) then raise exception 'Teacher ACL mismatch'; end if;
 end loop;
 if not (select relrowsecurity from pg_class where oid='liveschool_internal.teacher_availability'::regclass)
 or exists(select from unnest(array['anon','authenticated','service_role']) r where has_table_privilege(r,'liveschool_internal.teacher_availability','select,insert,update,delete,truncate,references,trigger,maintain'))
 then raise exception 'Availability access mismatch'; end if;
 if auth.uid() is not null or public.teacher_hours() is distinct from '[]'::jsonb or public.teacher_homework_responses(null) is not null then raise exception 'Unexpected access'; end if;
end $verify$;
select count(*) slots from liveschool_internal.teacher_availability;
rollback;
