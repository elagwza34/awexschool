begin read only;
do $check$
declare n text;
begin
 foreach n in array array['review_paid_booking','book_remedial_sessions','approve_meeting_provider','record_transfer_evidence','open_held_file','review_service_assignment','final_teacher_statement'] loop
   if exists(select from pg_proc p join pg_namespace s on s.oid=p.pronamespace
     where s.nspname='public' and p.proname=n) then
     raise exception 'Check existing object %',n;
   end if;
 end loop;
 if to_regclass('finance.bookings') is null or to_regclass('liveschool_internal.operational_requests') is null
 or to_regclass('public.class_sessions') is null or to_regclass('finance.payouts') is null
 then raise exception 'Missing journey dependencies'; end if;
end $check$;
rollback;
