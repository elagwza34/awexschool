begin read only;
do $$ begin
 if to_regprocedure('public.publish_group_homework(uuid,text,text,date,boolean)') is null or has_function_privilege('authenticated','public.run_service_deadlines()','execute')
 or has_function_privilege('authenticated','public.receive_meeting_data(uuid,text,text,jsonb,jsonb)','execute')
 or has_function_privilege('anon','public.finance_prepare_settlement(uuid,text)','execute')
 or not has_function_privilege('authenticated','public.decide_operation(uuid,boolean,text)','execute')
 or not has_function_privilege('authenticated','public.finish_teaching_session(uuid)','execute')
 or not exists(select from pg_trigger where tgrelid='finance.payouts'::regclass and tgname='settlement_check' and tgenabled='O')
 then raise exception 'Unexpected Batch 05 grants or triggers'; end if;
 if to_regclass('cron.job') is not null then
   if not exists(select from cron.job where jobname='liveschool-support-deadlines' and active
       and command='select public.run_service_deadlines()') then raise exception 'Review scheduled support worker'; end if;
 end if;
 if not has_function_privilege('service_role','public.run_service_deadlines()','execute')
 or has_function_privilege('anon','public.finance_session_queue()','execute')
 or has_function_privilege('authenticated','public.recording_source(uuid)','execute')
 then raise exception 'Review worker and queue grants'; end if;
end $$;
select count(*) as payout_mismatch from finance.payouts p join finance.earnings e on p.earning=e.id
 where p.settled_at is null and p.amount_minor<>e.amount_minor;
rollback;
