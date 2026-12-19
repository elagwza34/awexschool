select to_jsonb(g) as original,md5(to_jsonb(g)::text) as session_digest,
(select json_agg(pg_get_functiondef(oid)) from pg_proc where proname in ('qualified','check_assignment_specialization','freeze_rosters')) routines,
(select json_agg(p) from pg_policies p where schemaname='public' and tablename='learning_groups') policies,
(select json_agg(pg_get_triggerdef(oid)) from pg_trigger where tgrelid='public.learning_groups'::regclass and not tgisinternal) dependencies
from public.learning_groups g join public.courses c on c.id=g.course_id where g.active and not liveschool_internal.qualified(g.teacher_id,c.grade_id,c.subject_id) and md5(to_jsonb(g)::text)='676aff8e45cc537249490ead52f8a2a0';
