begin read only;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('authorize_chat_review','public.authorize_chat_review(p_actor uuid, p_grant boolean, p_reason text) -> boolean','authenticated'),
('chat_review_queue','public.chat_review_queue() -> jsonb','authenticated'),
('review_held_message','public.review_held_message(p_id uuid, p_reason text, p_allow boolean) -> text','authenticated'),
('my_message_held','public.my_message_held(p_thread uuid, p_request uuid) -> boolean','authenticated'),
('open_held_file','public.open_held_file(p_id uuid, p_reason text) -> text','authenticated'),
('attest_held_file','public.attest_held_file(p_id uuid, p_actor uuid, p_key text, p_digest text) -> boolean','service_role'),
('submit_portal_file','public.submit_portal_file(p_thread uuid, p_request uuid, p_body text, p_name text) -> boolean','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 if exists(select from unnest(array['liveschool_internal.chat_reviewers'::regclass,'liveschool_internal.held_messages'::regclass,'liveschool_internal.chat_review_events'::regclass]) t cross join unnest(array['authenticated','service_role','anon']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain')) then raise exception 'Private table grant or RLS mismatch';end if;
 if (select count(*) from public.chat_messages)<>12 or (select count(*) from public.chat_threads)<>7 or has_any_column_privilege('authenticated','public.chat_messages','insert') or has_any_column_privilege('authenticated','public.chat_messages','update') or has_table_privilege('authenticated','public.chat_messages','delete') or not exists(select from storage.buckets where id='portal-private' and not public) or (select count(*) from pg_policies where schemaname='storage' and tablename='objects' and permissive='RESTRICTIVE' and (qual like '%portal-private%' or with_check like '%portal-private%'))<5 then raise exception 'Chat scope mismatch'; end if;
end $verify$;
select 7 as checked;
rollback;
