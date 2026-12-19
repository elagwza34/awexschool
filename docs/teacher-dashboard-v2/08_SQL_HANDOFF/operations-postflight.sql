begin read only;
do $$ begin
 if (select count(*) from storage.buckets where id in ('portal-private','lesson-media') and not public)<>2
 or not exists(select from finance.group_defaults where capacity=10)
 or has_function_privilege('anon','public.approve_group_order(uuid,integer,time)','execute')
 or has_function_privilege('authenticated','public.import_presence(text,text,text,uuid,timestamptz,timestamptz)','execute')
 or has_function_privilege('authenticated','public.claim_meeting_job(text)','execute')
 or not has_function_privilege('authenticated','public.teacher_export(text,uuid,uuid,date,date)','execute')
 or not has_function_privilege('authenticated','public.confirm_execution(uuid)','execute')
 or not has_function_privilege('authenticated','public.thread_files(uuid,timestamptz,uuid)','execute')
 or has_table_privilege('authenticated','finance.execution_confirmations','insert')
 or has_table_privilege('authenticated','liveschool_internal.portal_files','select')
 then raise exception 'operations postflight failed'; end if;
end $$;
select count(*) as historical_groups from public.learning_groups;
select count(*) as historical_earnings from finance.earnings;
select schemaname,tablename,policyname,cmd from pg_policies where schemaname='storage' and tablename='objects';
rollback;
