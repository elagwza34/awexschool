begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $install$
begin
 if exists(select from cron.job where jobname='liveschool-support-deadlines' or command ilike '%run_service_deadlines%') or exists(select from liveschool_internal.support_clock) or exists(select from liveschool_internal.operational_requests) then raise exception 'Scheduler baseline changed'; end if;
 perform cron.schedule('liveschool-support-deadlines','* * * * *','select public.run_service_deadlines()');
end $install$;
do $verify$
begin
 if (select count(*) from cron.job where jobname='liveschool-support-deadlines' and active and command='select public.run_service_deadlines()' and schedule='* * * * *')<>1 or has_function_privilege('authenticated','public.run_service_deadlines()','execute') then raise exception 'Scheduler verification failed'; end if;
end $verify$;
rollback;
select not exists(select from cron.job where jobname='liveschool-support-deadlines') as rolled_back;
