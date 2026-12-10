begin read only;

do $$
begin
  if not exists (select 1 from pg_trigger
    where tgrelid = 'public.course_assignment_submissions'::regclass
      and tgname = 'guard_assignment_submission_archive' and tgenabled in ('O','A')
      and not tgisinternal)
    or not has_table_privilege('service_role','public.course_assignment_submissions','INSERT')
    or not has_column_privilege('service_role','public.course_assignment_submissions','feedback','UPDATE')
    or has_column_privilege('service_role','public.course_assignment_submissions','assignment_id','UPDATE')
    or has_table_privilege('service_role','public.course_assignment_submissions','DELETE')
    or has_function_privilege('authenticated','liveschool_internal.guard_assignment_submission_archive()','EXECUTE')
    then raise exception 'Assignment archive verification failed';
  end if;
end
$$;

rollback;
