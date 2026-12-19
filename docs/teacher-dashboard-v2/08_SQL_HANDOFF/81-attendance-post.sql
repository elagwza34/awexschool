begin read only;
do $verify$
declare f regprocedure;
begin
 if (select md5(jsonb_agg(to_jsonb(c)-'teacher_reviewed_at' order by c.session_id,c.student_id)::text) from public.session_attendance c) is distinct from '353315642d9a4d33ee886bd0c607bdc7'
 or exists(select from public.session_attendance where teacher_reviewed_at is not null) then raise exception 'Marks changed'; end if;
 foreach f in array array['public.document_instruction(uuid,timestamptz,timestamptz,jsonb,text)'::regprocedure,'public.teacher_session_marks(uuid)'::regprocedure] loop
 if not has_function_privilege('authenticated',f,'execute') or has_function_privilege('anon',f,'execute') or has_function_privilege('service_role',f,'execute') then raise exception 'Attendance grant mismatch'; end if;
 end loop;
 if exists(select from unnest(array['liveschool_internal.presence'::regclass,'liveschool_internal.required_time'::regclass]) t cross join unnest(array['anon','authenticated','service_role']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain') or has_function_privilege(r,'liveschool_internal.connection(uuid,uuid)','execute'))
 or public.teacher_session_marks(null) is not null then raise exception 'Attendance isolation mismatch'; end if;
end $verify$;
select count(*) marks from public.session_attendance;
rollback;
