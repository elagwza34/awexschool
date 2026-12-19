begin read only;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('can_submit_file','public.can_submit_file(p_thread uuid) -> boolean','authenticated'),
('thread_files','public.thread_files(p_thread uuid, p_before timestamp with time zone, p_before_id uuid) -> TABLE(id uuid, body text, created_at timestamp with time zone, mine boolean, sender_name text, asset text)','authenticated'),
('qualification_files','public.qualification_files(p_admin boolean) -> jsonb','authenticated'),
('verify_qualification','public.verify_qualification(p_name text, p_approved boolean, p_reason text) -> boolean','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 
 if (select count(*) from public.chat_messages)<>12 or (select count(*) from public.chat_threads)<>7 or has_any_column_privilege('authenticated','public.chat_messages','insert') or has_any_column_privilege('authenticated','public.chat_messages','update') or has_table_privilege('authenticated','public.chat_messages','delete') or not exists(select from storage.buckets where id='portal-private' and not public) or (select count(*) from pg_policies where schemaname='storage' and tablename='objects' and permissive='RESTRICTIVE' and (qual like '%portal-private%' or with_check like '%portal-private%'))<5 then raise exception 'Chat scope mismatch'; end if;
end $verify$;
select 4 as checked;
rollback;
