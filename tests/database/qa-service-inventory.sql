-- Read-only inventory for a disposable local schema. No student or credential data.
begin transaction isolation level repeatable read read only;
set local statement_timeout = '20s';
select current_setting('server_version_num') as qa_pg_version;
select e.extname as qa_extension from pg_extension e order by 1;
select case when to_regclass('cron.job') is null then 'no cron catalog'
  else 'inspect scheduled jobs before enabling workers' end as qa_scheduler;
select pubname as qa_publication, count(*) as tables from pg_publication_tables
 where pubname='supabase_realtime' group by pubname;
with targets as (
  select unnest(array['public.account_roles','public.profiles','public.teacher_profiles',
    'public.guardian_links','public.course_enrollments','public.group_members',
    'public.learning_groups','public.chat_messages','finance.entitlements','storage.objects']) as name
)
select name as qa_target, coalesce(c.relrowsecurity,false) as rls,
  (select count(*) from pg_policy where polrelid=c.oid) as policies,
  (select count(*) from pg_trigger where tgrelid=c.oid and not tgisinternal and tgenabled<>'D') as triggers
from targets left join pg_class c on c.oid=to_regclass(name) order by 1;
select id as qa_bucket, public from storage.buckets where id in ('portal-private','finance-receipts','lesson-media') order by 1;
select proname as qa_rpc, oid::regprocedure as signature,
  has_function_privilege('anon',oid,'execute') as anon,
  has_function_privilege('authenticated',oid,'execute') as authenticated,
  has_function_privilege('service_role',oid,'execute') as backend
from pg_proc where pronamespace='public'::regnamespace and proname in
  ('assign_created_account_role','teacher_workspace','finance_learning_access',
   'can_submit_file','submit_portal_file','messaging_thread_list') order by 1;
rollback;
