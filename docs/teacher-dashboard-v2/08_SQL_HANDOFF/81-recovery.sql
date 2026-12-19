with f as (
 select p.* from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname in ('public','finance','liveschool_internal','academic','auth')
 and p.proname in ('selected_exam_results','exam_results','messaging_active','uid','has_active_role','immutable','log','allowed','guard_closed_period','finance_period_preview','finance_close_period','manage_class_session','manage_remedial_session','teacher_workspace','can_read_course_lessons','course_lesson_total','followup_rules','grading_options','access_allowed','executor_for','connection','teacher_session_marks','document_instruction','record_session_attendance','teacher_service_report','teacher_earning_entries','teacher_export','assign_created_account_role','submit_teacher_profile','submit_teacher_identity','publish_identity','replace_teacher_thumbnail','read_teacher_thumbnail','teacher_hours','change_teacher_hours','teacher_homework_responses','teacher_work_summary','teacher_assignment_write')
), t as (
 select c.* from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname in ('academic','finance','public','liveschool_internal') and c.relname in ('attempts','guardian_links','profiles','courses','postings','period_closures','exams','versions','account_roles','course_units','lessons','followup_rules','grading_options','session_attendance','session_attendance_events','session_roster_entries','session_roster_snapshots','mark_rules','teacher_profiles','teacher_profile_changes','teacher_thumbnails','course_assignments','course_assignment_submissions','group_members','course_enrollments','learning_groups','class_sessions','remedial_classes','teacher_availability')
)
select current_user as actor,
 (select json_agg(c order by c.session_id,c.student_id) from public.session_attendance c) attendance_backup,
 (select md5(jsonb_agg(to_jsonb(c) order by c.session_id,c.student_id)::text) from public.session_attendance c) attendance_digest,
 (select json_agg(g) from information_schema.column_privileges g where table_schema='public' and table_name='account_roles') role_grants,
 (select json_agg(json_build_object('role',r,'execute',has_function_privilege(r,'public.assign_created_account_role(uuid,text)','execute'))) from unnest(array['anon','authenticated','service_role']) r) role_execute,
 (select json_agg(c order by c.id) from public.teacher_profile_changes c) profile_requests,
 (select md5(jsonb_agg(to_jsonb(c) order by c.id)::text) from public.teacher_profile_changes c) request_digest,
 (select json_agg(c order by c.id) from public.class_sessions c) session_backup,
 (select md5(jsonb_agg(to_jsonb(c) order by c.id)::text) from public.class_sessions c) session_digest,
 (select json_agg(pg_get_constraintdef(oid)) from pg_constraint where conrelid='public.class_sessions'::regclass) constraints,
 (select json_agg(json_build_object('column',attname,'type',format_type(atttypid,atttypmod),'acl',attacl,'required',attnotnull)) from pg_attribute where attrelid='public.class_sessions'::regclass and attnum>0) columns,
 (select json_agg(json_build_object('ddl',pg_get_functiondef(oid),'acl',proacl,'owner',proowner::regrole,'roles',array(select r from unnest(array['anon','authenticated','service_role']) r where has_function_privilege(r,oid,'execute')))) from f) routines,
 (select json_agg(json_build_object('name',oid::regclass,'acl',relacl,'rls',relrowsecurity,'owner',relowner::regrole)) from t) relations,
 (select json_agg(p) from pg_policies p where (schemaname,tablename) in (select relnamespace::regnamespace::text,relname from t)) policies,
 (select json_agg(pg_get_triggerdef(oid)) from pg_trigger where tgrelid in (select oid from t) and not tgisinternal) triggers,
 (select json_agg(d) from pg_depend d where (classid='pg_proc'::regclass and objid in (select oid from f)) or (refclassid='pg_class'::regclass and refobjid in (select oid from t))) dependencies,
 (select count(*) from academic.attempts) attempts,(select count(*) from public.guardian_links) links,
 (select count(*) from finance.postings) postings;
