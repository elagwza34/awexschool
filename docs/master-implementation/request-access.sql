begin read only;
select relrowsecurity,privilege,has_table_privilege('authenticated',oid,privilege) as granted
from pg_class cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER','REFERENCES']) privilege
where oid='public.remedial_join_requests'::regclass;
select policyname,cmd,roles from pg_policies where schemaname='public' and tablename='remedial_join_requests';
rollback;
