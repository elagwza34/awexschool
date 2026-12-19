begin read only;
set local statement_timeout='10s';
select to_regclass('public.course_editions') is null as editions_absent,
 to_regprocedure('public.selected_exam_results(uuid)') is null as result_filter_absent,
 to_regprocedure('public.save_course_edition(uuid,uuid,text,text,text,text,jsonb,boolean)') is null as save_absent,
 to_regprocedure('public.assign_course_draft(uuid,text,text,text,text,text)') is null as assignment_absent,
 to_regprocedure('public.decide_course_edition(uuid,text,text,bigint,integer)') is null as decision_absent,
 to_regprocedure('liveschool_internal.edition_role(text)') is null as helper_absent,
 to_regprocedure('liveschool_internal.protect_course_publication()') is null as guard_absent;
select oid::regprocedure,prosecdef,proconfig,md5(replace(prosrc,chr(13),'')) as body_md5
from pg_proc where oid in ('finance.access_allowed(uuid,uuid,uuid)'::regprocedure,
 'public.finance_calculate_earning(uuid,uuid,uuid)'::regprocedure,'public.exam_results()'::regprocedure,
 'public.finance_create_offer(uuid,uuid,text,text,bigint,integer,integer,timestamptz,timestamptz,timestamptz)'::regprocedure,
 'public.finance_transition_offer(uuid,boolean,text)'::regprocedure,
 'liveschool_internal.has_active_role(uuid,text[])'::regprocedure);
select table_name,string_agg(column_name||' '||data_type,', ' order by ordinal_position)
from information_schema.columns where table_schema='public' and table_name in
 ('teacher_profiles','grades','courses','lessons','course_units','lesson_completions','in_app_notifications','class_sessions')
 group by table_name;
select tablename,indexdef from pg_indexes where schemaname='public' and tablename in ('course_units','lessons','teacher_profiles');
select (select count(*) from finance.managed_courses) managed,
 (select count(*) from finance.legacy_access) legacy,
 (select count(*) from finance.entitlements) rights,
 (select count(*) from public.courses where teacher_id is null) unassigned;
rollback;
