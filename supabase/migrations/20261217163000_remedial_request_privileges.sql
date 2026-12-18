-- R08. Match the existing SELECT, INSERT and UPDATE policies.
begin;
set local lock_timeout='4s';
set local statement_timeout='15s';
revoke delete,truncate,references,trigger on table public.remedial_join_requests from authenticated;
do $check$
begin
 if has_table_privilege('authenticated','public.remedial_join_requests','DELETE,TRUNCATE,REFERENCES,TRIGGER')
    or not (select relrowsecurity from pg_class where oid='public.remedial_join_requests'::regclass)
    or not has_table_privilege('authenticated','public.remedial_join_requests','SELECT')
    or not has_table_privilege('authenticated','public.remedial_join_requests','INSERT')
    or not has_table_privilege('authenticated','public.remedial_join_requests','UPDATE')
 then raise exception 'unexpected effective remedial request privileges'; end if;
end
$check$;
commit;
