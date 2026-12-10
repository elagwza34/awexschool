begin read only;

select current_database() as database_name,
       to_regclass('supabase_migrations.schema_migrations') is not null as ledger_present,
       to_regprocedure('public.reporting_activity(date,date,uuid,uuid,text,text,uuid,text)') is not null as report_present,
       to_regprocedure('liveschool_internal.remedial_allowed(text)') is not null as remedial_scope_present,
       to_regprocedure('liveschool_internal.can_access_attendance_session(uuid)') is not null as session_permission_present,
       to_regprocedure('liveschool_internal.can_read_attendance_row(uuid,uuid)') is not null as attendance_permission_present;

select p.oid::regprocedure as report, md5(pg_get_functiondef(p.oid)) as definition_fingerprint,
       p.proacl as execute_grants
from pg_proc p
where p.oid = to_regprocedure('public.reporting_activity(date,date,uuid,uuid,text,text,uuid,text)');

select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and (table_name, column_name) in (('course_assignments','archived_at'),
    ('course_assignment_submissions','feedback'), ('class_sessions','remedial_class_id'),
    ('class_sessions','group_id'), ('remedial_classes','grade_id'), ('remedial_classes','subject_id'))
order by table_name, column_name;

select conname, pg_get_constraintdef(oid)
from pg_constraint
where conrelid in (to_regclass('public.course_assignment_submissions'), to_regclass('public.class_sessions'))
  and contype in ('f','c')
order by conname;

rollback;
