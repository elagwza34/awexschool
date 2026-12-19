with expected(name,contract) as (values
('attendance_rules','public.attendance_rules(p_min integer, p_grace integer, p_hours integer) -> jsonb | authenticated | definer'),
('course_lesson_total','public.course_lesson_total(p_course uuid) -> bigint | authenticated | definer'),
('followup_rules','public.followup_rules(p_save boolean, p_attendance integer, p_homework integer, p_exam integer) -> jsonb | authenticated | definer'),
('document_instruction','public.document_instruction(p_session uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_outages jsonb, p_reason text) -> boolean | authenticated | definer'),
('teacher_session_marks','public.teacher_session_marks(p_session uuid) -> jsonb | authenticated | definer'),
('change_teacher_hours','public.change_teacher_hours(p_day integer, p_start integer, p_end integer, p_remove uuid) -> boolean | authenticated | definer'),
('finance_close_period','public.finance_close_period(p_course uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_expected jsonb, p_reason text) -> uuid | authenticated | definer'),
('finance_period_preview','public.finance_period_preview(p_course uuid, p_start timestamp with time zone, p_end timestamp with time zone) -> jsonb | authenticated | definer'),
('read_teacher_thumbnail','public.read_teacher_thumbnail(p_token uuid) -> text | service_role | definer'),
('replace_teacher_thumbnail','public.replace_teacher_thumbnail(p_actor uuid, p_image text) -> boolean | service_role | definer'),
('selected_exam_results','public.selected_exam_results(p_student uuid) -> TABLE(attempt uuid, exam uuid, title text, student_name text, score numeric, maximum numeric, passed boolean, published_at timestamp with time zone, details jsonb, effective boolean) | authenticated | definer'),
('submit_teacher_identity','public.submit_teacher_identity(p_bio text, p_qualification text, p_phone text, p_name text, p_years integer) -> uuid | authenticated | definer'),
('teacher_export','public.teacher_export(p_format text, p_group uuid, p_class uuid, p_start date, p_until date) -> jsonb | authenticated | definer'),
('teacher_homework_responses','public.teacher_homework_responses(p_task uuid) -> jsonb | authenticated | definer'),
('teacher_hours','public.teacher_hours(p_teacher uuid) -> jsonb | authenticated | definer'),
('teacher_workspace','public.teacher_workspace() -> jsonb | authenticated | definer')),
actual as (select e.*, 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)||' | '||array_to_string(array(select r from unnest(array['anon','authenticated','service_role']) r where has_function_privilege(r,p.oid,'execute')),'/')||' | '||case when p.prosecdef then 'definer' else 'invoker' end as observed, p.proconfig from expected e left join pg_proc p on p.pronamespace='public'::regnamespace and p.proname=e.name)
select count(*) matches,array_agg(name) filter(where contract is distinct from observed or not coalesce('search_path=""'=any(proconfig),false)) mismatches from actual;
