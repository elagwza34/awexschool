begin read only;
do $verify$
declare dep text;
begin
 foreach dep in array array['public.teacher_assignment_write(text,uuid,uuid,uuid,text,text,date,text)',
 'public.teacher_service_report(uuid,uuid,date,date)','public.teacher_work_summary()','public.teacher_earning_entries()',
 'public.teacher_attendance_history(uuid)','public.submit_teacher_profile(text,text,text)','public.review_teacher_profile(uuid,boolean,text)'] loop
   if to_regprocedure(dep) is null or not has_function_privilege('authenticated',dep,'execute') or
      has_function_privilege('anon',dep,'execute') then raise exception 'Routine access mismatch %',dep; end if;
 end loop;
 if (select count(*) from pg_class where oid in ('public.teacher_profile_changes'::regclass,
  'public.assignment_review_history'::regclass) and relrowsecurity)<>2 then raise exception 'Missing RLS'; end if;
 if has_table_privilege('authenticated','public.course_assignment_submissions','select,update')
   or has_table_privilege('authenticated','public.teacher_profile_changes','insert,update,delete')
   or has_table_privilege('authenticated','public.assignment_review_history','select,update') then
   raise exception 'Unexpected table access'; end if;
 if exists(select from public.course_assignments a left join public.learning_groups g on g.id=a.group_id
    where a.group_id is not null and g.course_id is distinct from a.course_id) then raise exception 'Assignment mismatch'; end if;
end $verify$;
select (select count(*) from public.course_assignments) as assignments,
 (select count(*) from public.course_assignment_submissions) as submissions;
select tgname,tgenabled,tgfoid::regprocedure from pg_trigger
 where tgname in ('notify_assignment_submission','notify_new_assignment','check_group_submission');
rollback;
