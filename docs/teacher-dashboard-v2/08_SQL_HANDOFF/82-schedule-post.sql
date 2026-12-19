begin read only;
do $verify$
begin
 if (select count(*) from cron.job where jobname='liveschool-support-deadlines' and active and command='select public.run_service_deadlines()' and schedule='* * * * *')<>1 or has_function_privilege('authenticated','public.run_service_deadlines()','execute') then raise exception 'Scheduler verification failed'; end if;
end $verify$;
select true as verified;
rollback;
