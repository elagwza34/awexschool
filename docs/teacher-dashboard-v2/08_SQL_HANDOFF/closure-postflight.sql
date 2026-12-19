begin read only;
do $$ declare fn text; tbl text;
begin
 foreach fn in array array['public.refund_items()','public.reject_refund(uuid,text)',
 'public.review_held_message(uuid,text,boolean)','public.authorize_chat_review(uuid,boolean,text)','public.chat_review_queue()',
 'public.close_remedial_operations(uuid,text)','public.configure_calendar(text,integer,integer,integer[],time,time,date[])',
 'public.await_requester(uuid,text)'] loop
 if not has_function_privilege('authenticated',fn,'execute') or has_function_privilege('anon',fn,'execute')
 or not (select prosecdef and proconfig is not null from pg_proc where oid=fn::regprocedure)
 then raise exception 'invalid_grant %',fn;end if;
 end loop;
 foreach tbl in array array['finance.issued_seats','academic.operational_closures','liveschool_internal.held_messages',
 'liveschool_internal.chat_reviewers','liveschool_internal.chat_review_events'] loop
 if has_table_privilege('authenticated',tbl,'select,insert,update,delete') or has_table_privilege('anon',tbl,'select,insert,update,delete')
 or not (select relrowsecurity from pg_class where oid=tbl::regclass) then raise exception 'invalid_table_access %',tbl;end if;
 end loop;
 if (select count(*) from pg_trigger where tgenabled='O' and (tgrelid,tgname) in (
 ('finance.entitlements'::regclass,'release_refunded_seat'),
 ('public.class_sessions'::regclass,'enforce_operational_window'),
 ('public.remedial_memberships'::regclass,'enforce_operational_membership'),
 ('liveschool_internal.support_clock'::regclass,'snapshot_service_clock'),
 ('public.support_replies'::regclass,'service_reply_clock')))<>5 then raise exception 'trigger_missing';end if;
end $$;
rollback;
