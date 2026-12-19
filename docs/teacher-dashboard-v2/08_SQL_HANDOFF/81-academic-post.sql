begin read only;
do $verify$
declare f regprocedure;
begin
 foreach f in array array['public.course_lesson_total(uuid)'::regprocedure,'public.followup_rules(boolean,int,int,int)'::regprocedure] loop
 if not has_function_privilege('authenticated',f,'execute') or has_function_privilege('anon',f,'execute') or has_function_privilege('service_role',f,'execute') then raise exception 'Academic grant mismatch'; end if;
 end loop;
 if not (select relrowsecurity from pg_class where oid='liveschool_internal.followup_rules'::regclass) or
 exists(select from unnest(array['anon','authenticated','service_role']) r where has_table_privilege(r,'liveschool_internal.followup_rules','select,insert,update,delete,truncate,references,trigger,maintain'))
 or auth.uid() is not null or public.course_lesson_total(null)<>0 or public.followup_rules() is not null then raise exception 'Academic isolation mismatch'; end if;
end $verify$;
select count(*) configured from liveschool_internal.followup_rules;
rollback;
