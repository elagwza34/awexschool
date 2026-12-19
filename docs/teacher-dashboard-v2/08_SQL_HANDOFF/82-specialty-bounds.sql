select (select count(*) from public.learning_groups g join public.courses c on c.id=g.course_id where g.active and not liveschool_internal.qualified(g.teacher_id,c.grade_id,c.subject_id)) unmatched,
(select array_agg(attname) from pg_attribute where attrelid='public.lessons'::regclass and attnum>0) lessons,
(select array_agg(attname) from pg_attribute where attrelid='public.courses'::regclass and attnum>0) courses,
(select count(*) from storage.buckets where id='course-covers') covers, to_regclass('public.remedial_activity') history;
