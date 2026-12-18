begin read only;
set local statement_timeout='10s';
do $check$
declare
  t regclass:='public.remedial_join_requests'::regclass;
  v text;
begin
  if not (select relrowsecurity from pg_class where oid=t)
     or (select array_agg(distinct polcmd::text order by polcmd::text) from pg_policy where polrelid=t)
       is distinct from array['a','r','w'] then raise exception 'Unexpected RLS state'; end if;
  foreach v in array array['SELECT','INSERT','UPDATE'] loop
    if not has_table_privilege('authenticated',t,v) then raise exception 'Missing %',v; end if;
  end loop;
  if has_table_privilege('authenticated',t,'DELETE,TRUNCATE,REFERENCES,TRIGGER') then
    raise exception 'Unexpected direct or inherited request grants';
  end if;
  if current_setting('server_version_num')::integer>=170000 then
    if has_table_privilege('authenticated',t,'MAINTAIN') then raise exception 'Unexpected MAINTAIN'; end if;
  end if;
end $check$;
rollback;
