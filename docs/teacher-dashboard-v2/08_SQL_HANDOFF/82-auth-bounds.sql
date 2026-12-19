select to_regclass('public.account_lifecycle_audit') audit,to_regprocedure('public.require_assurance()') hook,to_regclass('liveschool_internal.teacher_security') mfa,
exists(select from pg_db_role_setting s cross join lateral unnest(s.setconfig) x where s.setrole in (0,'authenticator'::regrole) and x like 'pgrst.db_pre_request=%') existing_hook,
(select array_agg(attname) from pg_attribute where attrelid=to_regclass('public.account_lifecycle_audit') and attnum>0) audit_fields,
(select count(*) from auth.mfa_factors where status='verified') factors,
(select count(*) from auth.sessions s left join public.profiles p on p.user_id=s.user_id where p.status is distinct from 'active') unready,
(select count(*) from public.profiles where status='active') active,
(select array_agg(tgname) from pg_trigger where tgrelid='public.profiles'::regclass and not tgisinternal) guards,
(select array_agg(n.nspname||'.'||c.relname) from pg_class c join pg_namespace n on c.relnamespace=n.oid where c.relrowsecurity and ((n.nspname='public' and c.relname in ('profiles','account_roles','guardian_links','teacher_profiles')) or (n.nspname='storage' and c.relname='objects') or (n.nspname='realtime' and c.relname='messages'))) protected;
