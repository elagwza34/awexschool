begin read only;

do $$
declare
  report regprocedure := 'public.reporting_activity(date,date,uuid,uuid,text,text,uuid,text)'::regprocedure;
  source text := pg_get_functiondef(report);
begin
  if strpos(source, 'join public.remedial_classes c on c.id = s.remedial_class_id') = 0
     or strpos(source, 'liveschool_internal.can_read_attendance_row(s.id, r.student_id)') = 0
     or not has_function_privilege('authenticated', report, 'EXECUTE')
     or has_function_privilege('anon', report, 'EXECUTE')
     or has_function_privilege('service_role', report, 'EXECUTE')
    then raise exception 'Scoped remedial reporting verification failed';
  end if;
end
$$;

rollback;
