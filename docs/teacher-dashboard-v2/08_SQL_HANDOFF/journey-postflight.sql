begin read only;
do $check$
declare n text;
begin
 foreach n in array array['review_paid_booking','book_remedial_sessions','approve_meeting_provider','record_transfer_evidence','open_held_file','review_service_assignment','final_teacher_statement'] loop
   if not exists(select from pg_proc p join pg_namespace s on s.oid=p.pronamespace
     where s.nspname='public' and p.proname=n and p.prosecdef and has_function_privilege('authenticated',p.oid,'execute')
     and not has_function_privilege('anon',p.oid,'execute')) then
     raise exception 'Check function and grants %',n;
   end if;
 end loop;
 if exists(select from liveschool_internal.teacher_departures d join public.account_roles r on d.teacher=r.user_id)
 or exists(select from finance.payouts group by earning having count(*)>1)
 or exists(select from pg_proc p join pg_namespace s on s.oid=p.pronamespace
   where s.nspname='public' and p.proname='attest_held_file' and has_function_privilege('authenticated',p.oid,'execute'))
 then raise exception 'Check role, settlement or file scope'; end if;
end $check$;
rollback;
