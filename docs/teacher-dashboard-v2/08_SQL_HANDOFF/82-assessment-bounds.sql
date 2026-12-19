select (select count(*) from public.course_assignments) homework,(select count(*) from public.course_assignments where group_id is not null) group_work,(select count(*) from public.course_assignment_submissions) submissions,
(select array_agg(proname) from pg_proc where pronamespace in ('liveschool_internal'::regnamespace,'academic'::regnamespace) and proname in ('manage','notify_event','notify_learner','family_scope','remedial_allowed','exam_responsible','qualified','eligible')) prerequisites,
(select array_agg(attname) from pg_attribute where attrelid='academic.versions'::regclass and attnum>0) version_columns,
(select array_agg(attname) from pg_attribute where attrelid='academic.attempts'::regclass and attnum>0) attempt_columns,
(select count(*) from academic.attempts where submitted_at is null) open_attempts;
