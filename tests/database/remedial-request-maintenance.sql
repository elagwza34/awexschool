begin;
do $$ begin
 if current_database() <> 'reporting024' or inet_server_addr() is distinct from '127.0.0.1'::inet then
   raise exception 'Disposable reporting024 only';
 end if;
 assert not has_table_privilege('authenticated','public.remedial_join_requests','MAINTAIN');
end $$;
grant maintain on public.remedial_join_requests to authenticated;
do $$ begin
 assert has_table_privilege('authenticated','public.remedial_join_requests','MAINTAIN');
 assert not has_table_privilege('authenticated','public.remedial_join_requests','MAINTAIN WITH GRANT OPTION');
end $$;
rollback;
\echo PASS maintenance grant recovery in disposable fixture
