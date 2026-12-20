-- Aggregate catalog and policy state only. No account identifiers or MFA secrets.
with routines as (
 select p.* from pg_proc p where oid in (
 'public.family_requests()'::regprocedure,
 'public.request_family_link(text,uuid)'::regprocedure,
 'public.review_family_link(uuid,boolean,text,boolean)'::regprocedure,
 'public.student_mfa_policy()'::regprocedure,
 'public.set_student_mfa(boolean)'::regprocedure,
 'liveschool_internal.assurance_ok()'::regprocedure)
), protected as (
 select c.* from pg_class c where oid in ('liveschool_internal.student_security'::regclass,
 'liveschool_internal.family_requests'::regclass)
)
select (select jsonb_object_agg(proname,md5(replace(prosrc,chr(13),''))) from routines) bodies,
 (select count(*) from routines where prosecdef and proconfig @> array['search_path=""']
 and has_function_privilege('authenticated',oid,'execute') and not has_function_privilege('anon',oid,'execute')
 and not has_function_privilege('service_role',oid,'execute')) guards,
 (select count(*) from protected where relrowsecurity and not has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE')
 and not has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE')) restricted,
 (select count(*) from public.guardian_links) link_count,
 (select count(*) from finance.postings) postings,
 (select count(*) from pg_indexes where schemaname='liveschool_internal' and indexname in ('one_family_invite','one_family_review')) unique_indexes,
 (select count(*) from pg_trigger where tgrelid='liveschool_internal.student_security'::regclass
 and tgname='immutable_student_security' and tgenabled='O') immutable,
 public.student_mfa_policy() mandatory,
 (select count(*) from pg_db_role_setting s cross join lateral unnest(s.setconfig) v
 where s.setrole='authenticator'::regrole and v='pgrst.db_pre_request=public.require_assurance') hook;
