select to_regclass('academic.grading_options') as grading,to_regclass('liveschool_internal.followup_rules') followup,
to_regprocedure('public.course_lesson_total(uuid)') existing,
(select prosrc from pg_proc where oid='liveschool_internal.can_read_course_lessons(uuid)'::regprocedure) course_guard,
exists(select from pg_attribute where attrelid='academic.versions'::regclass and attname='grading_policy') grading_policy;
