-- Owner preflight for three December migrations. This script performs no writes.
BEGIN READ ONLY;
WITH required_columns(rel, col, expected_type) AS (
  VALUES
    ('public.grades','id','text'), ('public.subjects','id','text'),
    ('public.profiles','user_id','uuid'), ('public.teacher_profiles','user_id','uuid'),
    ('public.teacher_profiles','subject_id','text'),
    ('public.guardian_links','guardian_id','uuid'), ('public.guardian_links','student_id','uuid'),
    ('public.class_sessions','id','uuid'), ('public.class_sessions','group_id','uuid'),
    ('public.class_sessions','teacher_id','uuid'), ('public.class_sessions','status',NULL),
    ('public.class_sessions','starts_at','timestamp with time zone'),
    ('public.class_sessions','ends_at','timestamp with time zone'),
    ('public.learning_groups','id','uuid'), ('public.learning_groups','course_id','uuid'),
    ('public.learning_groups','teacher_id','uuid'), ('public.learning_groups','active','boolean'),
    ('public.group_members','group_id','uuid'), ('public.group_members','student_id','uuid'),
    ('public.session_roster_entries','session_id','uuid'), ('public.session_roster_entries','student_id','uuid'),
    ('public.chat_threads','kind','text'), ('public.chat_threads','course_id','uuid'),
    ('public.chat_messages','client_request_id','uuid'), ('public.chat_participants','last_read_message','uuid'),
    ('public.in_app_notifications','recipient_id','uuid'), ('public.in_app_notifications','thread_id','uuid')
), required_functions(signature) AS (
  VALUES ('public.manage_class_session(uuid,uuid,uuid,text,timestamptz,integer,boolean)'),
         ('finance.access_allowed(uuid,uuid,uuid)'),
         ('liveschool_internal.messaging_active(uuid,text[])'),
         ('liveschool_internal.messaging_can_read(uuid)'),
         ('liveschool_internal.messaging_signal(uuid)'),
         ('liveschool_internal.messaging_member(uuid,uuid)'),
         ('public.messaging_thread_list()'), ('public.send_message(uuid,uuid,text)')
)
SELECT jsonb_build_object(
  'missing_or_mismatched_columns', ARRAY(
    SELECT r.rel || '.' || r.col FROM required_columns r
    LEFT JOIN pg_attribute a ON a.attrelid=to_regclass(r.rel) AND a.attname=r.col
      AND a.attnum>0 AND NOT a.attisdropped
    WHERE a.attnum IS NULL OR (r.expected_type IS NOT NULL AND format_type(a.atttypid,NULL)<>r.expected_type)),
  'missing_functions', ARRAY(SELECT signature FROM required_functions WHERE to_regprocedure(signature) IS NULL),
  'validated_existing_chat_scope', EXISTS(SELECT 1 FROM pg_constraint
    WHERE conrelid=to_regclass('public.chat_threads') AND conname='messaging_thread_scope' AND convalidated),
  'existing_group_chat_finance_gate', coalesce(strpos(pg_get_functiondef(
    to_regprocedure('liveschool_internal.messaging_member(uuid,uuid)')), 'finance.access_allowed')>0,false),
  'remedial_classes_exists', to_regclass('public.remedial_classes') IS NOT NULL,
  'session_meetings_exists', to_regclass('public.session_meetings') IS NOT NULL,
  'remedial_chat_column_exists', EXISTS(SELECT 1 FROM pg_attribute
    WHERE attrelid=to_regclass('public.chat_threads') AND attname='remedial_class_id' AND NOT attisdropped)
) AS preflight;
COMMIT;
