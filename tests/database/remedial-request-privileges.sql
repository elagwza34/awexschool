begin;
set local role authenticated;
do $$
begin
 assert has_table_privilege(current_user,'public.remedial_join_requests','SELECT');
 assert has_table_privilege(current_user,'public.remedial_join_requests','INSERT');
 assert has_table_privilege(current_user,'public.remedial_join_requests','UPDATE');
 assert not has_table_privilege(current_user,'public.remedial_join_requests','DELETE,TRUNCATE,TRIGGER,REFERENCES');
 begin
   delete from public.remedial_join_requests where false;
   assert false;
 exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Rehearse restoration of the four direct, non-grantable ACL entries only
-- inside the disposable clone. Roll back the rehearsal before the next test.
do $$
begin
 if current_database() <> 'reporting024' or inet_server_addr() is distinct from '127.0.0.1'::inet then
   raise exception 'Disposable reporting024 only';
 end if;
end $$;
savepoint corrected;
grant delete,truncate,references,trigger on public.remedial_join_requests to authenticated;
do $$
declare v text;
begin
 foreach v in array array['DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
   assert has_table_privilege('authenticated','public.remedial_join_requests',v);
   assert not has_table_privilege('authenticated','public.remedial_join_requests',v||' WITH GRANT OPTION');
 end loop;
end $$;
rollback to corrected;
do $$ begin
 assert not has_table_privilege('authenticated','public.remedial_join_requests','DELETE,TRUNCATE,REFERENCES,TRIGGER');
end $$;
rollback;
\echo PASS disposable remedial grant recovery rehearsal
