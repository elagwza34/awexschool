-- PostgreSQL 17 added MAINTAIN separately from row-level DML privileges.
begin;
set local lock_timeout='4s';
set local statement_timeout='15s';
do $check$
declare
  t regclass := 'public.remedial_join_requests'::regclass;
  v text;
begin
  if current_setting('server_version_num')::integer < 170000 then return; end if;
  if not (select relrowsecurity from pg_class where oid=t)
     or has_table_privilege('authenticated',t,'DELETE,TRUNCATE,REFERENCES,TRIGGER')
     or has_table_privilege('authenticated',t,'MAINTAIN WITH GRANT OPTION') then
    raise exception 'Unexpected request grants or RLS. Reconcile first.';
  end if;
  if has_table_privilege('authenticated',t,'MAINTAIN') then
    execute 'revoke maintain on table public.remedial_join_requests from authenticated restrict';
  end if;
  if has_table_privilege('authenticated',t,'MAINTAIN') then
    raise exception 'Unexpected inherited maintenance privilege';
  end if;
  foreach v in array array['SELECT','INSERT','UPDATE'] loop
    if not has_table_privilege('authenticated',t,v) then
      raise exception 'Required request privilege missing: %',v;
    end if;
  end loop;
end $check$;
commit;
