begin read only;
do $preflight$
declare dep text;
begin
 foreach dep in array array['public.profiles','public.teacher_profiles','public.course_assignments',
 'public.course_assignment_submissions','public.group_members','public.learning_groups','public.course_enrollments',
 'public.remedial_classes','public.remedial_memberships','public.session_roster_entries','public.session_attendance',
 'public.session_attendance_events','academic.exams','academic.versions','academic.releases','finance.earnings',
 'finance.agreements','finance.payouts','public.lesson_completions'] loop
   if to_regclass(dep) is null then raise exception 'Missing relation %',dep; end if;
 end loop;
 foreach dep in array array['auth.uid()','academic.manage(uuid,uuid,uuid)',
 'liveschool_internal.messaging_academic(uuid,uuid,uuid)','liveschool_internal.has_active_role(uuid,text[])',
 'public.reporting_activity(date,date,uuid,uuid,text,text,uuid,text)','finance.access_allowed(uuid,uuid,uuid)'] loop
   if to_regprocedure(dep) is null then raise exception 'Missing routine %',dep; end if;
 end loop;
 if exists(select from information_schema.columns where table_schema='academic' and table_name='exams' and column_name='created_by')
 then raise exception 'Exam author column already exists'; end if;
 if exists(select from information_schema.columns where table_schema='public' and table_name='course_assignments'
   and column_name in ('group_id','author_id')) or to_regclass('public.assignment_review_history') is not null
   or to_regclass('public.teacher_profile_changes') is not null then raise exception 'Overlapping change detected'; end if;
 if (select count(*) from pg_trigger where (tgname,tgrelid) in
    (('notify_new_assignment','public.course_assignments'::regclass),
     ('notify_assignment_submission','public.course_assignment_submissions'::regclass)))<>2 then
   raise exception 'Unexpected notification trigger baseline'; end if;
end $preflight$;
select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid),md5(pg_get_functiondef(p.oid)) definition_digest
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname in ('public','academic','liveschool_internal') and (p.proname like 'exam_%' or p.proname in
('read_lesson_progress','reporting_activity','manage','messaging_academic','notify_application_event'));
select table_name,grantee,privilege_type from information_schema.role_table_grants
where table_schema='public' and table_name in ('course_assignments','course_assignment_submissions');
select (select count(*) from public.course_assignments) as assignments,
 (select count(*) from public.course_assignment_submissions) as submissions;
rollback;
