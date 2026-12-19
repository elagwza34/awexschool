begin read only;
do $check$
declare f regprocedure;
begin
 foreach f in array array['public.finance_period_preview(uuid,timestamptz,timestamptz)'::regprocedure,'public.finance_close_period(uuid,timestamptz,timestamptz,jsonb,text)'::regprocedure] loop
  if not has_function_privilege('authenticated',f,'execute') or has_function_privilege('anon',f,'execute') or has_function_privilege('service_role',f,'execute') or not (select prosecdef from pg_proc where oid=f) then raise exception 'Period ACL mismatch'; end if;
 end loop;
 if not (select relrowsecurity from pg_class where oid='finance.period_closures'::regclass)
 or exists(select from finance.period_closures)
 or exists(select from finance.postings)
 or exists(select from unnest(array['anon','authenticated','service_role']) r where has_table_privilege(r,'finance.period_closures','select,insert,update,delete,truncate,references,trigger,maintain'))
 or not exists(select from pg_trigger where tgrelid='finance.postings'::regclass and tgname='posting_period' and tgfoid='finance.guard_closed_period()'::regprocedure and tgenabled='O')
 then raise exception 'Period verification failed'; end if;
end $check$;
select count(*) as postings from finance.postings;
rollback;
