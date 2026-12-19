begin read only;
do $check$
declare f regprocedure;
begin
 if (select md5(jsonb_agg(to_jsonb(c)-'mark_rule' order by c.id)::text) from public.class_sessions c) is distinct from 'fce8b11a86e95875576c2636ffb68bf2'
 or exists(select from public.class_sessions c where c.mark_rule<>liveschool_internal.latest_rule())
 or not exists(select from liveschool_internal.mark_rules where minimum=75 and grace=15 and hours=24)
 then raise exception 'Session integrity mismatch'; end if;
 foreach f in array array['public.teacher_workspace()'::regprocedure,'public.attendance_rules(int,int,int)'::regprocedure] loop
 if not has_function_privilege('authenticated',f,'execute') or has_function_privilege('anon',f,'execute') or has_function_privilege('service_role',f,'execute') or not (select prosecdef and prorettype='jsonb'::regtype from pg_proc where oid=f)
 then raise exception 'Function grant mismatch'; end if;
 end loop;
 if exists(select from unnest(array['liveschool_internal.mark_rules'::regclass,'finance.execution_confirmations'::regclass,'liveschool_internal.session_requests'::regclass]) t cross join unnest(array['anon','authenticated','service_role']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain'))
 then raise exception 'Table access mismatch'; end if;
 if auth.uid() is not null or public.teacher_workspace() is not null or public.attendance_rules() is not null then raise exception 'Unexpected access'; end if;
end $check$;
select count(*) sessions, (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='public.teacher_workspace()'::regprocedure) workspace from public.class_sessions;
rollback;
