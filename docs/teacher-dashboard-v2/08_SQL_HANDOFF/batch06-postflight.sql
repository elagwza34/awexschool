begin read only;
do $$ begin
 if not exists(select from pg_db_role_setting where setrole='authenticator'::regrole
 and 'pgrst.db_pre_request=public.require_assurance()'=any(setconfig) or setrole='authenticator'::regrole
 and 'pgrst.db_pre_request=public.require_assurance'=any(setconfig))
 or not exists(select from pg_policies where schemaname='storage' and policyname='teacher_factor_storage' and permissive='RESTRICTIVE')
 or not exists(select from pg_policies where schemaname='realtime' and policyname='teacher_factor_realtime' and permissive='RESTRICTIVE')
 then raise exception 'Review assurance enforcement'; end if;
 if has_function_privilege('anon','public.review_production(uuid,boolean,text,bigint)','execute')
 or has_function_privilege('authenticated','public.bind_destination(uuid,uuid,text,text,text)','execute')
 or has_function_privilege('anon','public.read_instruction(uuid)','execute')
 or has_function_privilege('anon','public.review_specialization(uuid,boolean,text)','execute')
 or has_function_privilege('anon','public.remedial_evaluations(text,uuid)','execute')
 or has_table_privilege('authenticated','finance.destinations','select')
 or has_table_privilege('authenticated','finance.production_reviews','update')
 then raise exception 'Review private grants'; end if;
 if exists(select from finance.earnings where num_nonnulls(order_id,session_id,production)<>1)
 or exists(select from academic.exams where num_nonnulls(course,remedial)<>1)
 then raise exception 'Review historical provenance'; end if;
end $$;
select count(*) as classes_requiring_review from public.remedial_classes c where status in ('active','scheduled') and
 (select count(*) from academic.exams x join academic.versions v on v.exam=x.id where x.remedial=c.id and v.state='published')<>2;
select count(*) as pending_legacy_instructions from finance.payouts p where p.settled_at is null and not exists(
 select from finance.payout_destinations d where d.payout=p.id and d.destination is not null);
rollback;
