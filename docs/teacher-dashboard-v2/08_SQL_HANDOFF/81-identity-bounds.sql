select (select count(*) from public.teacher_profile_changes) pending_rows,
(select array_agg(attname) from pg_attribute where attrelid='public.teacher_profiles'::regclass and attnum>0) col,
(select array_agg(attname) from pg_attribute where attrelid='public.teacher_profile_changes'::regclass and attnum>0) changes,
to_regprocedure('public.submit_teacher_profile(text,text,text)') submit,
to_regclass('liveschool_internal.teacher_thumbnails') thumbs,
exists(select from pg_db_role_setting s cross join lateral unnest(s.setconfig) x where s.setrole in (0,'authenticator'::regrole) and x like 'pgrst.db_pre_request=%') hook,
(select count(*) from auth.mfa_factors where status='verified') enrolled;
