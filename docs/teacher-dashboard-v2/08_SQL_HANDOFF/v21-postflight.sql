begin read only;
do $$ declare fn text; tbl text;
begin
 foreach fn in array array['public.quote_term(uuid,text,uuid[])','public.accept_term(uuid,text,uuid[],uuid,jsonb)',
 'public.recommend_excuse(uuid,text)','public.published_exam_scores(uuid)',
 'public.prepare_remedial_pair(uuid,uuid,uuid,text,integer,numeric,timestamptz,timestamptz)'] loop
 if not has_function_privilege('authenticated',fn,'execute') or has_function_privilege('anon',fn,'execute')
 then raise exception 'v21_invalid_rpc_grant %',fn; end if;
 end loop;
 foreach tbl in array array['finance.bookings','finance.booking_items','academic.pair_plans','liveschool_internal.required_time'] loop
 if has_table_privilege('authenticated',tbl,'select,insert,update,delete') or has_table_privilege('anon',tbl,'select,insert,update,delete')
 then raise exception 'v21_direct_access %',tbl; end if;
 end loop;
 if not exists(select from pg_trigger where tgrelid='academic.releases'::regclass and tgname='release_after_close' and tgenabled='O')
 then raise exception 'v21_release_guard_missing'; end if;
end $$;
rollback;
