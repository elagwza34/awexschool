begin read only;
set local statement_timeout='10s';
do $$
declare t regclass:='public.remedial_join_requests'::regclass; v text;
begin
  if not (select relrowsecurity from pg_class where oid=t)
    or (select array_agg(distinct polcmd::text order by polcmd::text) from pg_policy where polrelid=t)
       is distinct from array['a','r','w'] then
    raise exception 'Unexpected RLS policy commands. Stop and review.';
  end if;
  foreach v in array array['SELECT','INSERT','UPDATE'] loop
    if not has_table_privilege('authenticated',t,v) then
      raise exception 'Required privilege missing: %',v;
    end if;
  end loop;
  foreach v in array array['DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
    if not has_table_privilege('authenticated',t,v) then
      raise exception 'Prior grant state changed. Reconcile before applying.';
    end if;
  end loop;
end $$;
rollback;
